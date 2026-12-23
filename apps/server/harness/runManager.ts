import { Sandbox } from "e2b";
import { prisma } from "db";
import { config } from "../config";
import { ensureProjectSandbox } from "../orchestrator/ensureProjectSandbox";
import { backupSandboxToS3 } from "../orchestrator/sandboxBackup";
import { runAgentLoop, RunCancelledError } from "./agentLoop";
import { RunEventStream, type RunEventPayload, type RunStatus, type ToolPart } from "./events";
import { createChatModel } from "./model";
import { agentTools } from "./tools";
import type { HistoryItem } from "./text";

export const TERMINAL_STATUSES: RunStatus[] = ["succeeded", "failed", "cancelled"];
const ACTIVE_STATUSES: RunStatus[] = ["queued", "running"];
const FINISHED_STREAM_TTL_MS = 5 * 60 * 1000;

type ActiveRun = {
  runId: string;
  projectId: string;
  chatId: string;
  userMessageId: string;
  controller: AbortController;
  stream: RunEventStream;
  timedOut: boolean;
  done: Promise<void>;
};

const activeByProject = new Map<string, ActiveRun>();
const reservedProjects = new Set<string>();
const streams = new Map<string, RunEventStream>();

export class RunConflictError extends Error {
  readonly runId: string | null;
  constructor(runId: string | null) {
    super("Brick is already working on this project. Wait for it to finish or stop it.");
    this.name = "RunConflictError";
    this.runId = runId;
  }
}

export function getActiveRunForProject(projectId: string) {
  const active = activeByProject.get(projectId);
  return active ? { runId: active.runId, chatId: active.chatId } : null;
}

export function getRunStream(runId: string) {
  return streams.get(runId) ?? null;
}

export async function startRun(input: {
  projectId: string;
  chatId: string;
  userMessageId: string;
}): Promise<{ runId: string }> {
  const { projectId, chatId, userMessageId } = input;

  if (activeByProject.has(projectId) || reservedProjects.has(projectId)) {
    throw new RunConflictError(activeByProject.get(projectId)?.runId ?? null);
  }

  reservedProjects.add(projectId);

  try {
    const staleBefore = new Date(Date.now() - config.AGENT_RUN_TIMEOUT_MS);
    const existing = await prisma.agentRun.findFirst({
      where: {
        chatId,
        status: { in: ACTIVE_STATUSES },
        startedAt: { gt: staleBefore },
      },
      select: { id: true },
    });

    if (existing) {
      throw new RunConflictError(existing.id);
    }

    const run = await prisma.agentRun.create({
      data: {
        chatId,
        userMessageId,
        status: "queued",
        model: config.OPENROUTER_MODEL,
      },
    });

    const stream = new RunEventStream(run.id);
    streams.set(run.id, stream);

    const active: ActiveRun = {
      runId: run.id,
      projectId,
      chatId,
      userMessageId,
      controller: new AbortController(),
      stream,
      timedOut: false,
      done: Promise.resolve(),
    };

    activeByProject.set(projectId, active);
    active.done = execute(active);

    return { runId: run.id };
  } finally {
    reservedProjects.delete(projectId);
  }
}

export function cancelRun(projectId: string, runId: string) {
  const active = activeByProject.get(projectId);
  if (!active || active.runId !== runId) {
    return false;
  }
  active.controller.abort();
  return true;
}

type StoredPart = {
  name?: unknown;
  summary?: unknown;
  args?: { path?: unknown };
};

/** Human-readable list of what an earlier reply did, from its persisted parts. */
function actionsFromParts(parts: unknown): string[] | undefined {
  if (!Array.isArray(parts) || parts.length === 0) {
    return undefined;
  }

  const actions = parts
    .map((part) => {
      const stored = part as StoredPart;
      if (typeof stored.summary === "string" && stored.summary.trim()) {
        return stored.summary.trim();
      }
      const path = stored.args?.path;
      if (typeof stored.name === "string" && typeof path === "string") {
        return `${stored.name} ${path}`;
      }
      return typeof stored.name === "string" ? stored.name : "";
    })
    .filter(Boolean)
    .slice(0, 30);

  return actions.length > 0 ? actions : undefined;
}

async function loadRunContext(active: ActiveRun) {
  const chat = await prisma.chat.findUnique({
    where: { id: active.chatId },
    include: {
      project: true,
      messages: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!chat) {
    throw new Error("Chat not found");
  }

  const index = chat.messages.findIndex((message) => message.id === active.userMessageId);
  const userMessage = chat.messages[index];

  if (!userMessage || userMessage.role !== "user") {
    throw new Error("User message for this run was not found");
  }

  const history: HistoryItem[] = chat.messages
    .slice(0, index)
    .filter((message) => message.role === "user" || message.role === "assistant")
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: message.content,
      actions:
        message.role === "assistant" ? actionsFromParts(message.parts) : undefined,
    }));

  return { project: chat.project, prompt: userMessage.content, history };
}

async function execute(active: ActiveRun) {
  const { stream, controller } = active;
  const timeout = setTimeout(() => {
    active.timedOut = true;
    controller.abort();
  }, config.AGENT_RUN_TIMEOUT_MS);

  let partialText = "";
  const parts: ToolPart[] = [];
  let steps = 0;

  const emit = (event: RunEventPayload) => {
    if (event.type === "text.delta") {
      partialText += event.text;
    } else if (event.type === "tool.finished") {
      steps++;
    }
    stream.emit(event);
  };

  let status: RunStatus = "failed";
  let errorMessage: string | undefined;
  let content = "";
  let mutated = false;
  let sandboxId: string | null = null;

  try {
    await prisma.agentRun.update({
      where: { id: active.runId },
      data: { status: "running" },
    });

    emit({ type: "run.started", projectId: active.projectId, chatId: active.chatId });

    const { project, prompt, history } = await loadRunContext(active);

    emit({ type: "status", message: "Starting sandbox…" });
    const ensured = await ensureProjectSandbox(project);
    sandboxId = ensured.sandboxId;
    emit({
      type: "sandbox.ready",
      sandboxId: ensured.sandboxId,
      previewUrl: ensured.previewUrl,
    });
    if (controller.signal.aborted) {
      throw new RunCancelledError();
    }

    const sandbox = await Sandbox.connect(ensured.sandboxId);

    const result = await runAgentLoop({
      sandbox,
      model: createChatModel(),
      tools: agentTools,
      prompt,
      history,
      signal: controller.signal,
      emit: (event) => {
        if (event.type === "tool.finished") {
          parts.push({
            id: event.id,
            name: event.name,
            args: {},
            ok: event.ok,
            summary: event.summary,
          });
        }
        emit(event);
      },
      options: {
        maxSteps: config.AGENT_MAX_STEPS,
        maxRepairs: config.AGENT_MAX_REPAIRS,
        verifyCommand: config.AGENT_VERIFY_COMMAND,
        outputLimit: config.TOOL_OUTPUT_LIMIT,
        historyMessages: config.AGENT_HISTORY_MESSAGES,
      },
    });

    status = "succeeded";
    content = result.text;
    mutated = result.mutated;
    steps = result.steps;
    parts.splice(0, parts.length, ...result.parts);
  } catch (error) {
    mutated = parts.length > 0;

    if (error instanceof RunCancelledError || controller.signal.aborted) {
      if (active.timedOut) {
        status = "failed";
        errorMessage = "The run took too long and was stopped.";
      } else {
        status = "cancelled";
      }
    } else {
      status = "failed";
      errorMessage = error instanceof Error ? error.message : "Unknown error";
      console.error(`[run ${active.runId}] failed`, error);
    }

    const prefix = partialText.trim() ? `${partialText.trim()}\n\n` : "";
    content =
      status === "cancelled"
        ? `${prefix}_Stopped by user._`
        : `${prefix}Something went wrong: ${errorMessage}`;
  } finally {
    clearTimeout(timeout);
  }

  let assistantMessage: unknown;

  try {
    const message = await prisma.message.create({
      data: {
        role: "assistant",
        content,
        parts: parts.length > 0 ? (parts as object[]) : undefined,
        chatId: active.chatId,
      },
    });
    assistantMessage = message;

    await prisma.agentRun.update({
      where: { id: active.runId },
      data: {
        status,
        error: errorMessage ?? null,
        steps,
        assistantMessageId: message.id,
        finishedAt: new Date(),
      },
    });

    await prisma.project.update({
      where: { id: active.projectId },
      data: { updatedAt: new Date() },
    });
  } catch (error) {
    console.error(`[run ${active.runId}] failed to persist result`, error);
    status = "failed";
    errorMessage = errorMessage ?? "Failed to save the result";
  }

  activeByProject.delete(active.projectId);

  stream.emit({
    type: "run.finished",
    status,
    message: assistantMessage,
    error: errorMessage,
  });

  setTimeout(() => streams.delete(active.runId), FINISHED_STREAM_TTL_MS).unref?.();

  if (mutated && sandboxId) {
    backupSandboxToS3(sandboxId, active.projectId).catch((error) => {
      console.error(`[run ${active.runId}] backup failed`, error);
    });
  }
}

export async function markInterruptedRuns() {
  const result = await prisma.agentRun.updateMany({
    where: { status: { in: ACTIVE_STATUSES } },
    data: {
      status: "failed",
      error: "Interrupted by a server restart",
      finishedAt: new Date(),
    },
  });

  if (result.count > 0) {
    console.warn(`[runs] marked ${result.count} interrupted run(s) as failed`);
  }
}

export async function shutdownRuns(graceMs = 10_000) {
  const runs = [...activeByProject.values()];
  if (runs.length === 0) {
    return;
  }

  console.log(`[runs] cancelling ${runs.length} active run(s)`);
  for (const run of runs) {
    run.controller.abort();
  }

  await Promise.race([
    Promise.allSettled(runs.map((run) => run.done)),
    new Promise((resolve) => setTimeout(resolve, graceMs)),
  ]);
}
