import "dotenv/config";
import { z } from "zod";

const numberFromEnv = (fallback: number) =>
  z.coerce.number().int().positive().default(fallback);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: numberFromEnv(3000),
  CLIENT_URL: z.string().default(""),
  JWT_SECRET: z.string().min(1, "JWT_SECRET is required"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  OPENROUTER_API_KEY: z.string().min(1, "OPENROUTER_API_KEY is required"),
  OPENROUTER_MODEL: z.string().default("openai/gpt-4o-mini"),

  E2B_API_KEY: z.string().min(1, "E2B_API_KEY is required"),
  E2B_TEMPLATE: z.string().optional(),
  E2B_TIMEOUT_MS: numberFromEnv(60 * 60 * 1000),

  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().optional(),

  AGENT_MAX_STEPS: numberFromEnv(40),
  AGENT_MAX_REPAIRS: z.coerce.number().int().min(0).default(2),
  AGENT_HISTORY_MESSAGES: numberFromEnv(20),
  AGENT_RUN_TIMEOUT_MS: numberFromEnv(15 * 60 * 1000),
  AGENT_VERIFY_COMMAND: z.string().default("npm run build"),
  TOOL_OUTPUT_LIMIT: numberFromEnv(12_000),

  RATE_LIMIT_RUNS_PER_HOUR: numberFromEnv(30),
});

export type Config = z.infer<typeof envSchema>;

function loadConfig(): Config {
  const raw = {
    ...process.env,
    OPENROUTER_API_KEY:
      process.env.OPENROUTER_API_KEY || process.env.OPEN_ROUTER_API_KEY,
  };

  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }

  const config = parsed.data;

  if (config.NODE_ENV === "production" && config.JWT_SECRET.length < 32) {
    console.warn(
      "[config] JWT_SECRET is shorter than 32 characters; use a long random secret in production"
    );
  }

  return config;
}

export const config = loadConfig();

export const CLIENT_ORIGIN = config.CLIENT_URL.replace(/\/$/, "");
