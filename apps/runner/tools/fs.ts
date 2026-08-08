import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export const WORKSPACE_DIR = process.env.WORKSPACE_DIR || "/workspace";

function resolveWorkspacePath(relativePath: string) {
  const normalized = path.normalize(relativePath).replace(/^(\.\.[/\\])+/, "");
  const absolute = path.resolve(WORKSPACE_DIR, normalized);

  if (
    absolute !== WORKSPACE_DIR &&
    !absolute.startsWith(WORKSPACE_DIR + path.sep)
  ) {
    throw new Error("Path escapes workspace");
  }

  return absolute;
}

export async function ensureWorkspace() {
  await mkdir(WORKSPACE_DIR, { recursive: true });
}

export async function writeWorkspaceFile(relativePath: string, content: string) {
  const target = resolveWorkspacePath(relativePath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content, "utf8");
}

export async function deleteWorkspacePath(relativePath: string) {
  const target = resolveWorkspacePath(relativePath);
  await rm(target, { recursive: true, force: true });
}

export async function readWorkspaceFile(relativePath: string) {
  const target = resolveWorkspacePath(relativePath);
  return readFile(target, "utf8");
}

export async function listWorkspacePath(relativePath = ".") {
  const target = resolveWorkspacePath(relativePath);
  const names = await readdir(target);

  return Promise.all(
    names.map(async (name) => {
      const info = await stat(path.join(target, name));
      return {
        name,
        type: info.isDirectory() ? ("directory" as const) : ("file" as const),
      };
    })
  );
}
