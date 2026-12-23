import {
  AIMessage,
  AIMessageChunk,
  HumanMessage,
  SystemMessage,
  ToolMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import type { BaseLanguageModelInput } from "@langchain/core/language_models/base";
import type { Runnable } from "@langchain/core/runnables";
import type { Sandbox } from "e2b";
import type { RunEventPayload, ToolPart } from "./events";
import { execInSandbox, formatExecResult } from "./exec";
import { buildProjectSnapshot, SYSTEM_PROMPT } from "./prompt";
import { executeTool, toLangChainTools, type AgentTool } from "./tools";
import { compactHistory, messageText, truncate, type HistoryItem } from "./text";

export class RunCancelledError extends Error {
  constructor() {
    super("Run was cancelled");
    this.name = "RunCancelledError";
  }
}

export type ToolCallingModel = {
  bindTools(tools: ReturnType<typeof toLangChainTools>): Runnable<
    BaseLanguageModelInput,
    AIMessageChunk
  >;
};

export type AgentLoopOptions = {
  maxSteps: number;
  maxRepairs: number;
  verifyCommand: string;
  outputLimit: number;
  historyMessages: number;
  modelTimeoutMs?: number;
};

export type AgentLoopInput = {
  sandbox: Sandbox;
  model: ToolCallingModel;
  tools: AgentTool[];
  prompt: string;
  history: HistoryItem[];
  signal: AbortSignal;
  emit: (event: RunEventPayload) => void;
  options: AgentLoopOptions;
};

export type AgentLoopResult = {
  text: string;
  parts: ToolPart[];
  steps: number;
  mutated: boolean;
  verified: boolean | null;
};

const MODEL_ATTEMPTS = 3;

function throwIfCancelled(signal: AbortSignal) {
  if (signal.aborted) {
    throw new RunCancelledError();
  }
}

function isRetryable(error: unknown) {
  const status =
    (error as { status?: number })?.status ??
    (error as { response?: { status?: number } })?.response?.status;

  if (typeof status === "number") {
    return status === 408 || status === 429 || status >= 500;
  }

  const message = error instanceof Error ? error.message : String(error);
  return /ECONNRESET|ETIMEDOUT|fetch failed|network|socket|timeout|rate limit|overloaded/i.test(
    message
  );
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new RunCancelledError());
      },
      { once: true }
    );
  });
}

async function streamModelTurn(
  model: Runnable<BaseLanguageModelInput, AIMessageChunk>,
  messages: BaseMessage[],
  signal: AbortSignal,
  timeoutMs: number,
  onText: (text: string) => void
): Promise<AIMessageChunk> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MODEL_ATTEMPTS; attempt++) {
    throwIfCancelled(signal);
    let emittedText = false;

    try {
      const callSignal = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
      const stream = await model.stream(messages, { signal: callSignal });
      let combined: AIMessageChunk | undefined;

      for await (const chunk of stream) {
        combined = combined ? combined.concat(chunk) : chunk;
        const text = messageText(chunk.content);
        if (text) {
          emittedText = true;
          onText(text);
        }
      }

      if (!combined) {
        throw new Error("Model returned an empty response");
      }

      return combined;
    } catch (error) {
      if (signal.aborted) {
        throw new RunCancelledError();
      }

      lastError = error;
      const canRetry = !emittedText && attempt < MODEL_ATTEMPTS && isRetryable(error);

      if (!canRetry) {
        break;
      }

      console.warn(`[agent] model call failed (attempt ${attempt}), retrying`, error);
      await sleep(1_000 * 2 ** (attempt - 1), signal);
    }
  }

  const message = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`The AI model request failed: ${message}`);
}

type NormalizedCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  parseError?: string;
};

function normalizeToolCalls(turn: AIMessageChunk, step: number): NormalizedCall[] {
  const calls: NormalizedCall[] = [];

  (turn.tool_calls ?? []).forEach((call, index) => {
    calls.push({
      id: call.id || `call_${step}_${index}`,
      name: call.name,
      args: (call.args ?? {}) as Record<string, unknown>,
    });
  });

  (turn.invalid_tool_calls ?? []).forEach((call, index) => {
    calls.push({
      id: call.id || `invalid_${step}_${index}`,
      name: call.name || "unknown",
      args: {},
      parseError: call.error || "Arguments were not valid JSON",
    });
  });

  return calls;
}

function verificationSkipped(output: string) {
  return /Missing script:?\s*"?build/i.test(output);
}

export async function runAgentLoop(input: AgentLoopInput): Promise<AgentLoopResult> {
  const { sandbox, tools, signal, emit, options } = input;
  const modelTimeoutMs = options.modelTimeoutMs ?? 180_000;
  const boundModel = input.model.bindTools(toLangChainTools(tools));

  emit({ type: "status", message: "Reading project…" });
  const snapshot = await buildProjectSnapshot(sandbox, signal);
  throwIfCancelled(signal);

  const messages: BaseMessage[] = [
    new SystemMessage(`${SYSTEM_PROMPT}\n\n${snapshot}`),
  ];

  for (const item of compactHistory(input.history, options.historyMessages)) {
    messages.push(
      item.role === "user" ? new HumanMessage(item.content) : new AIMessage(item.content)
    );
  }

  messages.push(new HumanMessage(input.prompt));

  const parts: ToolPart[] = [];
  let allText = "";
  let mutated = false;
  let mutatedSinceVerify = false;
  let repairs = 0;
  let verified: boolean | null = null;

  const toolCtx = {
    sandbox,
    signal,
    outputLimit: options.outputLimit,
    onMutate: () => {
      mutated = true;
      mutatedSinceVerify = true;
    },
  };

  type Verification = { ok: boolean; skipped: boolean; output: string };

  const runVerification = async (): Promise<Verification> => {
    emit({ type: "status", message: "Checking the build…" });
    emit({ type: "verify.started", command: options.verifyCommand });

    const result = await execInSandbox(sandbox, options.verifyCommand, {
      signal,
      timeoutMs: 180_000,
    });
    throwIfCancelled(signal);

    const output = truncate(formatExecResult(result), 6_000);

    if (verificationSkipped(output)) {
      emit({ type: "verify.finished", ok: true, output: "No build script; skipped." });
      verified = null;
      return { ok: true, skipped: true, output };
    }

    const ok = result.exitCode === 0;
    verified = ok;
    emit({ type: "verify.finished", ok, output: ok ? "Build succeeded." : output });
    return { ok, skipped: false, output };
  };

  for (let step = 1; step <= options.maxSteps; step++) {
    throwIfCancelled(signal);
    emit({ type: "status", message: step === 1 ? "Thinking…" : "Working…" });

    if (allText && !allText.endsWith("\n\n")) {
      allText += "\n\n";
      emit({ type: "text.delta", text: "\n\n" });
    }

    let turnText = "";
    const turn = await streamModelTurn(boundModel, messages, signal, modelTimeoutMs, (text) => {
      turnText += text;
      allText += text;
      emit({ type: "text.delta", text });
    });

    const calls = normalizeToolCalls(turn, step);

    messages.push(
      new AIMessage({
        content: turnText,
        tool_calls: calls.map((call) => ({
          id: call.id,
          name: call.name,
          args: call.args,
          type: "tool_call" as const,
        })),
      })
    );

    if (calls.length === 0) {
      if (mutatedSinceVerify && options.verifyCommand) {
        mutatedSinceVerify = false;
        const verification = await runVerification();

        if (!verification.ok && repairs < options.maxRepairs) {
          repairs++;
          messages.push(
            new HumanMessage(
              `[Automated check] \`${options.verifyCommand}\` failed after your changes. Fix the errors below, then reply with a short summary.\n\n${verification.output}`
            )
          );
          continue;
        }
      }

      const text = turnText.trim() || allText.trim() || "Done.";
      const suffix =
        verified === false
          ? "\n\n⚠️ The project still has build errors. Ask me to fix them, or describe what you see."
          : "";

      return { text: text + suffix, parts, steps: step, mutated, verified };
    }

    for (const call of calls) {
      throwIfCancelled(signal);
      emit({
        type: "tool.started",
        id: call.id,
        name: call.name,
        args: summarizeArgs(call.args),
      });

      const execution = call.parseError
        ? {
            ok: false,
            output: `Error: could not parse arguments for ${call.name}: ${call.parseError}. Send valid JSON arguments.`,
            summary: `Invalid call to ${call.name}`,
            mutated: false,
          }
        : await executeTool(tools, call.name, call.args, toolCtx);

      const part: ToolPart = {
        id: call.id,
        name: call.name,
        args: summarizeArgs(call.args),
        ok: execution.ok,
        summary: execution.summary,
      };
      parts.push(part);

      emit({
        type: "tool.finished",
        id: call.id,
        name: call.name,
        ok: execution.ok,
        summary: execution.summary,
      });

      messages.push(
        new ToolMessage({
          content: execution.output,
          tool_call_id: call.id,
          name: call.name,
        })
      );
    }
  }

  // Steps ran out. If files changed since the last check, still verify the
  // build once so the user knows whether the partial work compiles.
  if (mutatedSinceVerify && options.verifyCommand) {
    mutatedSinceVerify = false;
    try {
      await runVerification();
    } catch (error) {
      if (signal.aborted) {
        throw new RunCancelledError();
      }
      console.warn("[agent] verification after step limit failed", error);
    }
  }

  let text = allText.trim();
  text =
    (text ? text + "\n\n" : "") +
    "I reached the step limit for a single request. Send another message to let me continue.";

  if (verified === true) {
    text += "\n\nThe build passes with the changes made so far.";
  } else if (verified === false) {
    text +=
      "\n\n⚠️ The project still has build errors. Send another message and I'll fix them.";
  }

  return { text, parts, steps: options.maxSteps, mutated, verified };
}

function summarizeArgs(args: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === "string" && value.length > 200) {
      out[key] = `${value.slice(0, 200)}… (${value.length} chars)`;
    } else {
      out[key] = value;
    }
  }
  return out;
}
