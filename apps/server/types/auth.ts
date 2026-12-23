import { z } from "zod";

export const signupBodySchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(6).max(200),
  name: z.string().trim().min(1).max(120).optional(),
});

export const signinBodySchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
});

export type SignupBody = z.infer<typeof signupBodySchema>;
export type SigninBody = z.infer<typeof signinBodySchema>;
