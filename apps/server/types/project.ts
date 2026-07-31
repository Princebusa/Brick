import { z } from "zod";

export const createProjectBodySchema = z.object({
  prompt: z.string().min(1),
  name: z.string().min(1).optional(),
});

export const updateProjectBodySchema = z.object({
  name: z.string().min(1).optional(),
  previewUrl: z.string().url().nullable().optional(),
});

export const createMessageBodySchema = z.object({
  content: z.string().min(1),
});

export type CreateProjectBody = z.infer<typeof createProjectBodySchema>;
export type UpdateProjectBody = z.infer<typeof updateProjectBodySchema>;
export type CreateMessageBody = z.infer<typeof createMessageBodySchema>;
