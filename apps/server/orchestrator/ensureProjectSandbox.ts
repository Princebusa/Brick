import { Sandbox } from "e2b";
import { spawnSandbox } from "./spawnSandbox";
import { restoreSandboxFromS3 } from "./sandboxBackup";

export async function isSandboxRunning(sandboxId: string) {
  try {
    const sandbox = await Sandbox.connect(sandboxId);
    return await sandbox.isRunning();
  } catch {
    return false;
  }
}

export async function ensureProjectSandbox(project: {
  id: string;
  sandboxId: string | null;
  previewUrl: string | null;
}) {
  if (project.sandboxId) {
    const running = await isSandboxRunning(project.sandboxId);
    if (running) {
      return {
        sandboxId: project.sandboxId,
        previewUrl: project.previewUrl,
        restored: false,
      };
    }
  }

  const spawned = await spawnSandbox(project.id);
  await restoreSandboxFromS3(spawned.sandboxId, project.id);

  return {
    sandboxId: spawned.sandboxId,
    previewUrl: spawned.previewUrl,
    restored: true,
  };
}
