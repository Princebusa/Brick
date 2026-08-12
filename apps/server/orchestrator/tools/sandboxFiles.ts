import path from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import type { Sandbox } from "e2b";

const WORKSPACE = "/home/user/app";

function resolveWorkspacePath(relativePath: string) {
  const cleaned = relativePath.replaceAll("\\", "/").replace(/^\/+/, "");
  const normalized = path.posix.normalize(cleaned).replace(/^(\.\.(\/|$))+/, "");
  const absolute = path.posix.resolve(WORKSPACE, normalized);

  if (absolute !== WORKSPACE && !absolute.startsWith(WORKSPACE + "/")) {
    throw new Error("Path escapes workspace");
  }

  return absolute;
}

export function createSandboxFileTools(sandbox: Sandbox) {
  const readFile = tool(
    async ({ path: filePath }) => {
      const absolute = resolveWorkspacePath(filePath);
      const content = await sandbox.files.read(absolute);
      return content;
    },
    {
      name: "read_file",
      description:
        "Read a file from the project sandbox. Use a path relative to the app root, e.g. src/App.tsx or package.json.",
      schema: z.object({
        path: z
          .string()
          .describe("Relative file path inside the app, e.g. src/App.tsx"),
      }),
    }
  );

  const writeFile = tool(
    async ({ path: filePath, content }) => {
      const absolute = resolveWorkspacePath(filePath);
      await sandbox.files.write(absolute, content);
      return `Wrote file: ${filePath}`;
    },
    {
      name: "write_file",
      description:
        "Create or edit (overwrite) a file in the project sandbox. Pass the full new file content.",
      schema: z.object({
        path: z
          .string()
          .describe("Relative file path inside the app, e.g. src/App.tsx"),
        content: z.string().describe("Full file contents to write"),
      }),
    }
  );

  const deleteFile = tool(
    async ({ path: filePath }) => {
      const absolute = resolveWorkspacePath(filePath);
      await sandbox.files.remove(absolute);
      return `Deleted: ${filePath}`;
    },
    {
      name: "delete_file",
      description:
        "Delete a file or folder from the project sandbox. Use a path relative to the app root.",
      schema: z.object({
        path: z
          .string()
          .describe("Relative path to delete, e.g. src/OldFile.tsx"),
      }),
    }
  );

  return [readFile, writeFile, deleteFile];
}
