import { z } from "zod";

const MAX_PROMPT_LENGTH = 20_000;

export const createProjectBodySchema = z.object({
  prompt: z.string().trim().min(1, "Prompt is required").max(MAX_PROMPT_LENGTH),
  name: z.string().trim().min(1).max(120).optional(),
});

export const updateProjectBodySchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
});

export const createMessageBodySchema = z.object({
  content: z.string().trim().min(1, "Message is required").max(MAX_PROMPT_LENGTH),
});

export type CreateProjectBody = z.infer<typeof createProjectBodySchema>;
export type UpdateProjectBody = z.infer<typeof updateProjectBodySchema>;
export type CreateMessageBody = z.infer<typeof createMessageBodySchema>;
