import { prisma } from "db";
import { runAgentV1, type AgentMessage } from "./agent/v1";

export async function runAgentForChat(chatId: string) {
  const chat = await prisma.chat.findUnique({
    where: { id: chatId },
    include: {
      project: true,
      messages: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!chat) {
    throw new Error("Chat not found");
  }

  const messages = chat.messages;

  if (messages.length === 0) {
    throw new Error("No messages in chat");
  }

  const latest = messages[messages.length - 1];

  if (!latest || latest.role !== "user") {
    throw new Error("Latest message must be from the user");
  }

  const history: AgentMessage[] = [];

  for (let i = 0; i < messages.length - 1; i++) {
    const item = messages[i];
    if (!item) {
      continue;
    }

    if (item.role === "user" || item.role === "assistant") {
      history.push({
        role: item.role,
        content: item.content,
      });
    }
  }

  const reply = await runAgentV1(
    latest.content,
    history,
    chat.project.sandboxId
  );

  const assistantMessage = await prisma.message.create({
    data: {
      role: "assistant",
      content: reply,
      chatId,
    },
  });

  return assistantMessage;
}
