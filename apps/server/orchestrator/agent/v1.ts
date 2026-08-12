import { ChatOpenRouter } from "@langchain/openrouter";
import {
  HumanMessage,
  SystemMessage,
  AIMessage,
  ToolMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import { Sandbox } from "e2b";
import { createSandboxFileTools } from "../tools/sandboxFiles";

const SYSTEM_PROMPT = `You are a coding assistant for a Lovable-like app builder.
Help the user build and edit their web app inside the sandbox.

You have tools to work with project files:
- read_file: read a file
- write_file: create or overwrite a file (edit)
- delete_file: delete a file or folder

Paths are relative to the app root (examples: src/App.tsx, package.json, index.html).
When the user asks to change the app, use the tools. Keep code simple and beginner-friendly.
After editing files, briefly explain what you changed.`;

const DEFAULT_MODEL = "poolside/laguna-xs-2.1:free";
const MAX_TOOL_STEPS = 12;

export type AgentMessage = {
  role: "user" | "assistant";
  content: string;
};

function getModel() {
  const apiKey = process.env.OPEN_ROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  return new ChatOpenRouter({
    model: process.env.OPENROUTER_MODEL || DEFAULT_MODEL,
    apiKey,
    temperature: 0.2,
  });
}

function messageText(content: unknown) {
  if (typeof content === "string") {
    return content;
  }

  if (!Array.isArray(content)) {
    return "";
  }

  let text = "";
  for (const part of content) {
    if (typeof part === "object" && part !== null && "text" in part) {
      text += String((part as { text: unknown }).text);
    }
  }
  return text;
}

export async function runAgentV1(
  prompt: string,
  history: AgentMessage[] = [],
  sandboxId?: string | null
) {
  const model = getModel();

  const messages: BaseMessage[] = [new SystemMessage(SYSTEM_PROMPT)];

  for (const item of history) {
    if (item.role === "user") {
      messages.push(new HumanMessage(item.content));
    } else {
      messages.push(new AIMessage(item.content));
    }
  }

  messages.push(new HumanMessage(prompt));

  if (!sandboxId) {
    const result = await model.invoke(messages);
    return messageText(result.content) || "No response from the model.";
  }

  const sandbox = await Sandbox.connect(sandboxId);
  const tools = createSandboxFileTools(sandbox);
  const modelWithTools = model.bindTools(tools);

  for (let step = 0; step < MAX_TOOL_STEPS; step++) {
    const result = await modelWithTools.invoke(messages);
    messages.push(result);

    const toolCalls = result.tool_calls;

    if (!toolCalls || toolCalls.length === 0) {
      return messageText(result.content) || "Done.";
    }

    for (const call of toolCalls) {
      const selected = tools.find((item) => item.name === call.name);
      let output = "";

      try {
        if (!selected) {
          output = `Unknown tool: ${call.name}`;
        } else {
          const toolResult = await selected.invoke(call.args);
          output = String(toolResult);
        }
      } catch (error) {
        output =
          error instanceof Error ? error.message : "Tool failed";
      }

      messages.push(
        new ToolMessage({
          content: output,
          tool_call_id: call.id || "",
        })
      );
    }
  }

  return "I hit the tool step limit. Try a smaller change.";
}
