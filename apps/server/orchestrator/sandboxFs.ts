import path from "node:path";
import { FileType, Sandbox } from "e2b";

export const WORKSPACE = "/home/user/app";

const HIDDEN_NAMES = new Set([
  "node_modules",
  ".git",
  "dist",
  ".vite",
]);

export function resolveWorkspacePath(relativePath = ".") {
  const cleaned = relativePath
    .replaceAll("\\", "/")
    .replace(/^\/+/, "");
  const normalized = path.posix
    .normalize(cleaned || ".")
    .replace(/^(\.\.(\/|$))+/, "");
  const absolute = path.posix.resolve(WORKSPACE, normalized);

  if (absolute !== WORKSPACE && !absolute.startsWith(WORKSPACE + "/")) {
    throw new Error("Path escapes workspace");
  }

  return absolute;
}

export type SandboxFileEntry = {
  name: string;
  type: "file" | "directory";
};

export async function connectSandbox(sandboxId: string) {
  return Sandbox.connect(sandboxId);
}

export async function listSandboxPath(
  sandboxId: string,
  relativePath = "."
): Promise<SandboxFileEntry[]> {
  const sandbox = await connectSandbox(sandboxId);
  const absolute = resolveWorkspacePath(relativePath);
  const entries = await sandbox.files.list(absolute);

  const result: SandboxFileEntry[] = [];

  for (const entry of entries) {
    if (HIDDEN_NAMES.has(entry.name)) {
      continue;
    }

    const isDir = entry.type === FileType.DIR || entry.type === "dir";

    result.push({
      name: entry.name,
      type: isDir ? "directory" : "file",
    });
  }

  result.sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === "directory" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  return result;
}

export async function readSandboxFile(
  sandboxId: string,
  relativePath: string
): Promise<string> {
  const sandbox = await connectSandbox(sandboxId);
  const absolute = resolveWorkspacePath(relativePath);
  return sandbox.files.read(absolute);
}
