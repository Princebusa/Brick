import { ChatOpenRouter } from "@langchain/openrouter";
import {
  HumanMessage,
  SystemMessage,
  AIMessage,
  type BaseMessage,
} from "@langchain/core/messages";

const SYSTEM_PROMPT = `You are a coding assistant for a Lovable-like app builder.
Help the user build web apps. Keep answers clear and practical.
When you write code, keep it simple and beginner-friendly.`;


const DEFAULT_MODEL = "poolside/laguna-xs-2.1:free";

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

export async function runAgentV1(prompt: string, history: AgentMessage[] = []) {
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

  const result = await model.invoke(messages);

  const content = result.content;

  if (typeof content === "string") {
    return content;
  }

  let text = "";
  for (const part of content) {
    if (typeof part === "object" && "text" in part) {
      text += part.text;
    }
  }

  return text;
}
