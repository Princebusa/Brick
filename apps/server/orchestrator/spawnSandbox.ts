import { Sandbox } from "e2b";
import { config } from "../config";
import { backupSandboxToS3 } from "./sandboxBackup";

export const PREVIEW_PORT = 5173;
const BACKUP_BEFORE_MS = 5 * 60 * 1000;

const backupTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function scheduleBackupBeforeTimeout(
  projectId: string,
  sandboxId: string,
  timeoutMs = config.E2B_TIMEOUT_MS
) {
  clearBackupTimer(projectId);

  const delay = Math.max(timeoutMs - BACKUP_BEFORE_MS, 30_000);

  const timer = setTimeout(() => {
    backupTimers.delete(projectId);
    backupSandboxToS3(sandboxId, projectId).catch((error) => {
      console.error(`Failed to backup project ${projectId} before timeout`, error);
    });
  }, delay);
  timer.unref?.();

  backupTimers.set(projectId, timer);
}

export function clearBackupTimer(projectId: string) {
  const existing = backupTimers.get(projectId);
  if (existing) {
    clearTimeout(existing);
    backupTimers.delete(projectId);
  }
}

export function clearAllBackupTimers() {
  for (const timer of backupTimers.values()) {
    clearTimeout(timer);
  }
  backupTimers.clear();
}

export async function spawnSandbox(projectId: string) {
  const timeoutMs = config.E2B_TIMEOUT_MS;
  const options = {
    timeoutMs,
    metadata: { projectId },
  };

  const sandbox = config.E2B_TEMPLATE
    ? await Sandbox.create(config.E2B_TEMPLATE, options)
    : await Sandbox.create(options);

  const previewUrl = `https://${sandbox.getHost(PREVIEW_PORT)}`;

  scheduleBackupBeforeTimeout(projectId, sandbox.sandboxId, timeoutMs);

  return {
    sandboxId: sandbox.sandboxId,
    previewUrl,
  };
}

export async function extendSandbox(projectId: string, sandboxId: string) {
  await Sandbox.setTimeout(sandboxId, config.E2B_TIMEOUT_MS);
  scheduleBackupBeforeTimeout(projectId, sandboxId);
}

export async function destroySandbox(sandboxId: string) {
  await Sandbox.kill(sandboxId);
}
