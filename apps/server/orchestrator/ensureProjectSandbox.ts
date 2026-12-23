import { Sandbox } from "e2b";
import { prisma } from "db";
import { extendSandbox, spawnSandbox } from "./spawnSandbox";
import { restoreSandboxFromS3 } from "./sandboxBackup";

export type ProjectSandbox = {
  sandboxId: string;
  previewUrl: string | null;
  restored: boolean;
};

const inFlight = new Map<string, Promise<ProjectSandbox>>();
const lastExtended = new Map<string, number>();
const EXTEND_EVERY_MS = 60_000;

export async function isSandboxRunning(sandboxId: string) {
  try {
    const sandbox = await Sandbox.connect(sandboxId);
    return await sandbox.isRunning();
  } catch {
    return false;
  }
}

async function resolveSandbox(project: {
  id: string;
  sandboxId: string | null;
  previewUrl: string | null;
}): Promise<ProjectSandbox> {
  if (project.sandboxId && (await isSandboxRunning(project.sandboxId))) {
    const last = lastExtended.get(project.id) ?? 0;
    if (Date.now() - last > EXTEND_EVERY_MS) {
      lastExtended.set(project.id, Date.now());
      await extendSandbox(project.id, project.sandboxId).catch((error) => {
        console.warn(`Failed to extend sandbox for project ${project.id}`, error);
      });
    }

    return {
      sandboxId: project.sandboxId,
      previewUrl: project.previewUrl,
      restored: false,
    };
  }

  const spawned = await spawnSandbox(project.id);
  await restoreSandboxFromS3(spawned.sandboxId, project.id);

  await prisma.project.update({
    where: { id: project.id },
    data: {
      sandboxId: spawned.sandboxId,
      previewUrl: spawned.previewUrl,
      s3Key: `projects/${project.id}`,
    },
  });
  lastExtended.set(project.id, Date.now());

  return {
    sandboxId: spawned.sandboxId,
    previewUrl: spawned.previewUrl,
    restored: true,
  };
}

/**
 * Returns a running sandbox for the project, spawning and restoring one from
 * S3 if needed, and persists the new sandbox on the project row. Concurrent
 * calls for the same project share a single spawn.
 */
export function ensureProjectSandbox(project: {
  id: string;
  sandboxId: string | null;
  previewUrl: string | null;
}): Promise<ProjectSandbox> {
  const pending = inFlight.get(project.id);
  if (pending) {
    return pending;
  }

  const promise = resolveSandbox(project).finally(() => {
    inFlight.delete(project.id);
  });

  inFlight.set(project.id, promise);
  return promise;
}

export function forgetProjectSandbox(projectId: string) {
  lastExtended.delete(projectId);
}
