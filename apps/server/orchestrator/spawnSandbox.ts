import { Sandbox } from "e2b";
import { backupSandboxToS3 } from "./sandboxBackup";

const DEFAULT_TIMEOUT_MS = 60 * 60 * 1000;
const PREVIEW_PORT = 5173;
const BACKUP_BEFORE_MS = 5 * 60 * 1000;

const backupTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleBackupBeforeTimeout(
  projectId: string,
  sandboxId: string,
  timeoutMs: number
) {
  const existing = backupTimers.get(projectId);
  if (existing) {
    clearTimeout(existing);
  }

  const delay = Math.max(timeoutMs - BACKUP_BEFORE_MS, 30_000);

  const timer = setTimeout(() => {
    backupSandboxToS3(sandboxId, projectId).catch((error) => {
      console.error(`Failed to backup project ${projectId} before timeout`, error);
    });
    backupTimers.delete(projectId);
  }, delay);

  backupTimers.set(projectId, timer);
}

export function clearBackupTimer(projectId: string) {
  const existing = backupTimers.get(projectId);
  if (existing) {
    clearTimeout(existing);
    backupTimers.delete(projectId);
  }
}

export async function spawnSandbox(projectId: string) {
  const template = process.env.E2B_TEMPLATE;
  const timeoutMs = Number(process.env.E2B_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;

  const options = {
    timeoutMs,
    metadata: { projectId },
  };

  const sandbox = template
    ? await Sandbox.create(template, options)
    : await Sandbox.create(options);

  const previewUrl = `https://${sandbox.getHost(PREVIEW_PORT)}`;

  scheduleBackupBeforeTimeout(projectId, sandbox.sandboxId, timeoutMs);

  return {
    sandboxId: sandbox.sandboxId,
    previewUrl,
  };
}

export async function destroySandbox(sandboxId: string) {
  await Sandbox.kill(sandboxId);
}
