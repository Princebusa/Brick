import { config, CLIENT_ORIGIN } from "./config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { prisma } from "db";
import authRoutes from "./routes/auth";
import projectRoutes from "./routes/projects";
import { errorHandler, notFoundHandler, securityHeaders } from "./lib/http";
import { FixedWindowLimiter, rateLimit } from "./lib/rateLimit";
import { markInterruptedRuns, shutdownRuns } from "./harness/runManager";
import { clearAllBackupTimers } from "./orchestrator/spawnSandbox";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(
  cors({
    origin: CLIENT_ORIGIN || true,
    credentials: true,
  })
);
app.use(securityHeaders);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

const authLimiter = new FixedWindowLimiter(20, 15 * 60 * 1000);
app.use(
  ["/auth/signin", "/auth/signup"],
  rateLimit(authLimiter, (req) => `auth:${req.ip}`, "Too many attempts. Try again in a few minutes.")
);

app.use("/auth", authRoutes);
app.use("/projects", projectRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

await markInterruptedRuns().catch((error) => {
  console.error("[boot] failed to mark interrupted runs", error);
});

const server = app.listen(config.PORT, () => {
  console.log(`Server running on http://localhost:${config.PORT}`);
});

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`[shutdown] received ${signal}`);

  server.close();
  clearAllBackupTimers();
  await shutdownRuns();
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  console.error("[process] unhandled rejection", reason);
});
