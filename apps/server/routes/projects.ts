import { Router, type Request } from "express";
import { prisma } from "db";
import { config } from "../config";
import { requireAuth } from "../middleware/auth";
import { asyncHandler, HttpError } from "../lib/http";
import { FixedWindowLimiter, rateLimit } from "../lib/rateLimit";
import { clearBackupTimer, destroySandbox } from "../orchestrator/spawnSandbox";
import {
  ensureProjectSandbox,
  forgetProjectSandbox,
} from "../orchestrator/ensureProjectSandbox";
import { backupSandboxToS3 } from "../orchestrator/sandboxBackup";
import { listSandboxPath, readSandboxFile } from "../orchestrator/sandboxFs";
import {
  cancelRun,
  getActiveRunForProject,
  getRunStream,
  RunConflictError,
  startRun,
  TERMINAL_STATUSES,
} from "../harness/runManager";
import type { RunEvent, RunStatus } from "../harness/events";
import {
  createProjectBodySchema,
  updateProjectBodySchema,
  createMessageBodySchema,
} from "../types/project";

const projects = Router();

projects.use(requireAuth);

const runLimiter = new FixedWindowLimiter(config.RATE_LIMIT_RUNS_PER_HOUR, 60 * 60 * 1000);
const limitRuns = rateLimit(
  runLimiter,
  (req) => `runs:${req.userId}`,
  "You've hit the hourly limit for AI requests. Please try again later."
);

const messagesInclude = {
  chat: {
    include: {
      messages: { orderBy: { createdAt: "asc" as const } },
    },
  },
};

function chatTitleFromPrompt(prompt: string) {
  const clean = prompt.trim().replace(/\s+/g, " ");
  if (clean.length <= 60) {
    return clean;
  }
  return clean.slice(0, 57) + "...";
}

function parseBody<T>(
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } },
  body: unknown
): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message || "Invalid body");
  }
  return parsed.data;
}

async function findOwnedProject(req: Request) {
  const project = await prisma.project.findFirst({
    where: { id: String(req.params.id), userId: req.userId! },
    include: { chat: true },
  });

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  return project;
}

async function startRunOrConflict(projectId: string, chatId: string, userMessageId: string) {
  try {
    return await startRun({ projectId, chatId, userMessageId });
  } catch (error) {
    if (error instanceof RunConflictError) {
      await prisma.message.delete({ where: { id: userMessageId } }).catch(() => {});
      throw new HttpError(409, error.message, { runId: error.runId });
    }
    throw error;
  }
}

projects.post(
  "/",
  limitRuns,
  asyncHandler(async (req, res) => {
    const { prompt, name } = parseBody(createProjectBodySchema, req.body);

    const project = await prisma.project.create({
      data: {
        name: name || chatTitleFromPrompt(prompt),
        userId: req.userId!,
        chat: {
          create: {
            title: chatTitleFromPrompt(prompt),
            messages: {
              create: { role: "user", content: prompt },
            },
          },
        },
      },
      include: messagesInclude,
    });

    const firstMessage = project.chat?.messages[0];
    if (!project.chat || !firstMessage) {
      throw new HttpError(500, "Chat was not created");
    }

    const { runId } = await startRun({
      projectId: project.id,
      chatId: project.chat.id,
      userMessageId: firstMessage.id,
    });

    res.status(201).json({ project, runId });
  })
);

projects.get(
  "/",
  asyncHandler(async (req, res) => {
    const list = await prisma.project.findMany({
      where: { userId: req.userId! },
      orderBy: { updatedAt: "desc" },
      include: {
        chat: { select: { id: true, title: true, createdAt: true } },
      },
    });

    res.json({ projects: list });
  })
);

projects.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
      include: messagesInclude,
    });

    if (!project) {
      throw new HttpError(404, "Project not found");
    }

    res.json({ project, activeRun: getActiveRunForProject(project.id) });
  })
);

projects.post(
  "/:id/sandbox",
  asyncHandler(async (req, res) => {
    const project = await findOwnedProject(req);
    const sandbox = await ensureProjectSandbox(project);
    res.json(sandbox);
  })
);

projects.get(
  "/:id/files",
  asyncHandler(async (req, res) => {
    const project = await findOwnedProject(req);
    const relativePath =
      typeof req.query.path === "string" && req.query.path ? req.query.path : ".";

    const sandbox = await ensureProjectSandbox(project);

    try {
      const entries = await listSandboxPath(sandbox.sandboxId, relativePath);
      res.json({ path: relativePath, entries });
    } catch (error) {
      throw new HttpError(
        400,
        error instanceof Error ? error.message : "Failed to list files"
      );
    }
  })
);

projects.get(
  "/:id/files/content",
  asyncHandler(async (req, res) => {
    const project = await findOwnedProject(req);
    const relativePath = typeof req.query.path === "string" ? req.query.path : "";

    if (!relativePath) {
      throw new HttpError(400, "path is required");
    }

    const sandbox = await ensureProjectSandbox(project);

    try {
      const content = await readSandboxFile(sandbox.sandboxId, relativePath);
      res.json({ path: relativePath, content });
    } catch (error) {
      throw new HttpError(
        400,
        error instanceof Error ? error.message : "Failed to read file"
      );
    }
  })
);

projects.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const data = parseBody(updateProjectBodySchema, req.body);
    const existing = await findOwnedProject(req);

    const project = await prisma.project.update({
      where: { id: existing.id },
      data,
      include: {
        chat: { select: { id: true, title: true, createdAt: true } },
      },
    });

    res.json({ project });
  })
);

projects.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const existing = await findOwnedProject(req);

    const active = getActiveRunForProject(existing.id);
    if (active) {
      cancelRun(existing.id, active.runId);
    }

    clearBackupTimer(existing.id);
    forgetProjectSandbox(existing.id);

    if (existing.sandboxId) {
      const sandboxId = existing.sandboxId;
      void destroySandbox(sandboxId).catch((error) => {
        console.error("Failed to destroy sandbox", error);
      });
    }

    await prisma.project.delete({ where: { id: existing.id } });

    res.json({ ok: true });
  })
);

projects.get(
  "/:id/chat",
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
      include: messagesInclude,
    });

    if (!project) {
      throw new HttpError(404, "Project not found");
    }
    if (!project.chat) {
      throw new HttpError(404, "Chat not found");
    }

    res.json({ chat: project.chat });
  })
);

projects.get(
  "/:id/messages",
  asyncHandler(async (req, res) => {
    const project = await findOwnedProject(req);
    if (!project.chat) {
      throw new HttpError(404, "Chat not found");
    }

    const messages = await prisma.message.findMany({
      where: { chatId: project.chat.id },
      orderBy: { createdAt: "asc" },
    });

    res.json({ messages });
  })
);

projects.post(
  "/:id/messages",
  limitRuns,
  asyncHandler(async (req, res) => {
    const { content } = parseBody(createMessageBodySchema, req.body);
    const project = await findOwnedProject(req);

    if (!project.chat) {
      throw new HttpError(404, "Chat not found");
    }

    const active = getActiveRunForProject(project.id);
    if (active) {
      throw new HttpError(409, new RunConflictError(active.runId).message, {
        runId: active.runId,
      });
    }

    const message = await prisma.message.create({
      data: { role: "user", content, chatId: project.chat.id },
    });

    const { runId } = await startRunOrConflict(project.id, project.chat.id, message.id);

    res.status(202).json({ message, runId });
  })
);

projects.get(
  "/:id/runs/active",
  asyncHandler(async (req, res) => {
    const project = await findOwnedProject(req);
    res.json({ run: getActiveRunForProject(project.id) });
  })
);

projects.post(
  "/:id/runs/:runId/cancel",
  asyncHandler(async (req, res) => {
    const project = await findOwnedProject(req);
    const cancelled = cancelRun(project.id, String(req.params.runId));

    if (!cancelled) {
      throw new HttpError(404, "No active run with that id");
    }

    res.status(202).json({ ok: true });
  })
);

projects.get(
  "/:id/runs/:runId/events",
  asyncHandler(async (req, res) => {
    const project = await findOwnedProject(req);
    const runId = String(req.params.runId);

    const run = await prisma.agentRun.findFirst({
      where: { id: runId, chatId: project.chat?.id ?? "" },
      include: { assistantMessage: true },
    });

    if (!run) {
      throw new HttpError(404, "Run not found");
    }

    const afterRaw = req.query.after ?? req.header("Last-Event-ID");
    const after = Number(afterRaw) || 0;

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    const send = (event: RunEvent) => {
      res.write(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    const stream = getRunStream(runId);

    if (!stream) {
      const status = run.status as RunStatus;
      send({
        type: "run.finished",
        runId,
        seq: Number.MAX_SAFE_INTEGER,
        ts: Date.now(),
        status: TERMINAL_STATUSES.includes(status) ? status : "failed",
        message: run.assistantMessage ?? undefined,
        error: run.error ?? (TERMINAL_STATUSES.includes(status) ? undefined : "Run was interrupted"),
      });
      res.end();
      return;
    }

    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, 15_000);

    let unsubscribe = () => {};
    const cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
    };

    unsubscribe = stream.subscribe((event) => {
      send(event);
      if (event.type === "run.finished") {
        cleanup();
        res.end();
      }
    }, after);

    if (stream.isClosed && !res.writableEnded) {
      cleanup();
      res.end();
    }

    req.on("close", cleanup);
  })
);

export default projects;
