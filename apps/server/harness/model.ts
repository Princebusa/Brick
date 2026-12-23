import { ChatOpenRouter } from "@langchain/openrouter";
import { config } from "../config";

export function createChatModel() {
  return new ChatOpenRouter({
    model: config.OPENROUTER_MODEL,
    apiKey: config.OPENROUTER_API_KEY,
    temperature: 0.2,
    maxRetries: 0,
  });
}
