import { Router } from "express";
import { prisma } from "db";
import { requireAuth } from "../middleware/auth";
import { runAgentForChat } from "../orchestrator";
import {
  clearBackupTimer,
  destroySandbox,
  spawnSandbox,
} from "../orchestrator/spawnSandbox";
import { ensureProjectSandbox } from "../orchestrator/ensureProjectSandbox";
import { backupSandboxToS3 } from "../orchestrator/sandboxBackup";
import {
  listSandboxPath,
  readSandboxFile,
} from "../orchestrator/sandboxFs";
import {
  createProjectBodySchema,
  updateProjectBodySchema,
  createMessageBodySchema,
} from "../types/project";

const projects = Router();

projects.use(requireAuth);

function chatTitleFromPrompt(prompt: string) {
  if (prompt.length <= 60) {
    return prompt;
  }
  return prompt.slice(0, 57) + "...";
}

async function saveSandboxOnProject(
  projectId: string,
  sandbox: { sandboxId: string; previewUrl: string | null }
) {
  return prisma.project.update({
    where: { id: projectId },
    data: {
      sandboxId: sandbox.sandboxId,
      previewUrl: sandbox.previewUrl,
      s3Key: `projects/${projectId}`,
    },
  });
}

projects.post("/", async (req, res) => {
  try {
    const parsed = createProjectBodySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid body" });
      return;
    }

    const { prompt, name } = parsed.data;
    const userId = req.userId!;

    const project = await prisma.project.create({
      data: {
        name: name || chatTitleFromPrompt(prompt),
        userId,
        s3Key: null,
        chat: {
          create: {
            title: chatTitleFromPrompt(prompt),
            messages: {
              create: {
                role: "user",
                content: prompt,
              },
            },
          },
        },
      },
      include: {
        chat: true,
      },
    });

    if (!project.chat) {
      res.status(500).json({ error: "Chat was not created" });
      return;
    }

    const sandbox = await spawnSandbox(project.id);

    await prisma.project.update({
      where: { id: project.id },
      data: {
        s3Key: `projects/${project.id}`,
        sandboxId: sandbox.sandboxId,
        previewUrl: sandbox.previewUrl,
      },
    });

    await runAgentForChat(project.chat.id);

    const updated = await prisma.project.findUnique({
      where: { id: project.id },
      include: {
        chat: {
          include: {
            messages: {
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });

    res.status(201).json({ project: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

projects.get("/", async (req, res) => {
  try {
    const userId = req.userId!;

    const list = await prisma.project.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      include: {
        chat: {
          select: {
            id: true,
            title: true,
            createdAt: true,
          },
        },
      },
    });

    res.json({ projects: list });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

projects.get("/:id", async (req, res) => {
  try {
    const userId = req.userId!;
    const id = req.params.id;

    const project = await prisma.project.findFirst({
      where: { id, userId },
      include: {
        chat: {
          include: {
            messages: {
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const sandbox = await ensureProjectSandbox(project);
    if (
      sandbox.sandboxId !== project.sandboxId ||
      sandbox.previewUrl !== project.previewUrl
    ) {
      await saveSandboxOnProject(project.id, sandbox);
    }

    const fresh = await prisma.project.findFirst({
      where: { id, userId },
      include: {
        chat: {
          include: {
            messages: {
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });

    res.json({ project: fresh });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

projects.get("/:id/files", async (req, res) => {
  try {
    const userId = req.userId!;
    const id = req.params.id;
    const relativePath =
      typeof req.query.path === "string" && req.query.path
        ? req.query.path
        : ".";

    const project = await prisma.project.findFirst({
      where: { id, userId },
    });

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const sandbox = await ensureProjectSandbox(project);
    if (sandbox.sandboxId !== project.sandboxId) {
      await saveSandboxOnProject(project.id, sandbox);
    }

    const entries = await listSandboxPath(sandbox.sandboxId, relativePath);
    res.json({ path: relativePath, entries });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to list files",
    });
  }
});

projects.get("/:id/files/content", async (req, res) => {
  try {
    const userId = req.userId!;
    const id = req.params.id;
    const relativePath =
      typeof req.query.path === "string" ? req.query.path : "";

    if (!relativePath) {
      res.status(400).json({ error: "path is required" });
      return;
    }

    const project = await prisma.project.findFirst({
      where: { id, userId },
    });

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const sandbox = await ensureProjectSandbox(project);
    if (sandbox.sandboxId !== project.sandboxId) {
      await saveSandboxOnProject(project.id, sandbox);
    }

    const content = await readSandboxFile(sandbox.sandboxId, relativePath);
    res.json({ path: relativePath, content });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to read file",
    });
  }
});

projects.patch("/:id", async (req, res) => {
  try {
    const parsed = updateProjectBodySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid body" });
      return;
    }

    const userId = req.userId!;
    const id = req.params.id;

    const existing = await prisma.project.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const project = await prisma.project.update({
      where: { id },
      data: parsed.data,
      include: {
        chat: {
          select: {
            id: true,
            title: true,
            createdAt: true,
          },
        },
      },
    });

    res.json({ project });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

projects.delete("/:id", async (req, res) => {
  try {
    const userId = req.userId!;
    const id = req.params.id;

    const existing = await prisma.project.findFirst({
      where: { id, userId },
      include: { chat: true },
    });

    if (!existing) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    if (existing.sandboxId) {
      await backupSandboxToS3(existing.sandboxId, existing.id).catch((error) => {
        console.error("Failed to backup sandbox before destroy", error);
      });
      clearBackupTimer(existing.id);
      await destroySandbox(existing.sandboxId).catch((error) => {
        console.error("Failed to destroy sandbox", error);
      });
    }

    await prisma.$transaction(async (tx) => {
      if (existing.chat) {
        await tx.message.deleteMany({
          where: { chatId: existing.chat.id },
        });
        await tx.chat.delete({
          where: { id: existing.chat.id },
        });
      }
      await tx.project.delete({
        where: { id },
      });
    });

    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

projects.get("/:id/chat", async (req, res) => {
  try {
    const userId = req.userId!;
    const id = req.params.id;

    const project = await prisma.project.findFirst({
      where: { id, userId },
      include: {
        chat: {
          include: {
            messages: {
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });

    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    if (!project.chat) {
      res.status(404).json({ error: "Chat not found" });
      return;
    }

    res.json({ chat: project.chat });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

projects.get("/:id/messages", async (req, res) => {
  try {
    const userId = req.userId!;
    const id = req.params.id;

    const project = await prisma.project.findFirst({
      where: { id, userId },
      include: { chat: true },
    });

    if (!project || !project.chat) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const messages = await prisma.message.findMany({
      where: { chatId: project.chat.id },
      orderBy: { createdAt: "asc" },
    });

    res.json({ messages });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

projects.post("/:id/messages", async (req, res) => {
  try {
    const parsed = createMessageBodySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid body" });
      return;
    }

    const userId = req.userId!;
    const id = req.params.id;

    const project = await prisma.project.findFirst({
      where: { id, userId },
      include: { chat: true },
    });

    if (!project || !project.chat) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const sandbox = await ensureProjectSandbox(project);
    if (sandbox.sandboxId !== project.sandboxId) {
      await saveSandboxOnProject(project.id, sandbox);
    }

    const message = await prisma.message.create({
      data: {
        role: "user",
        content: parsed.data.content,
        chatId: project.chat.id,
      },
    });

    const assistantMessage = await runAgentForChat(project.chat.id);

    await prisma.project.update({
      where: { id },
      data: { updatedAt: new Date() },
    });

    res.status(201).json({
      message,
      assistantMessage,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

export default projects;
