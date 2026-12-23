import { z } from "zod";
import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import type { Sandbox } from "e2b";
import { WORKSPACE, resolveWorkspacePath } from "../orchestrator/sandboxFs";
import { checkCommand } from "./commandPolicy";
import { execInSandbox, formatExecResult } from "./exec";
import { applyEdit, shellQuote, truncate, withLineNumbers } from "./text";

const IGNORED_DIRS = ["node_modules", ".git", "dist", ".vite", "build", ".next"];
const MAX_COMMAND_TIMEOUT_MS = 120_000;
const READ_ONLY_COMMAND =
  /^(ls|cat|head|tail|wc|pwd|echo|grep|find|tree|which|node\s+-v|npm\s+(ls|list|view|outdated)|npm\s+run\s+(build|lint|typecheck)|npx\s+tsc\b[^|;&]*--noEmit)\b[^;&|>]*$/;

export type ToolContext = {
  sandbox: Sandbox;
  signal: AbortSignal;
  outputLimit: number;
  onMutate: (path: string) => void;
};

export type AgentTool<S extends z.ZodObject = z.ZodObject> = {
  name: string;
  description: string;
  schema: S;
  mutates: boolean;
  run: (args: z.infer<S>, ctx: ToolContext) => Promise<string>;
  summarize?: (args: z.infer<S>, output: string) => string;
};

function defineTool<S extends z.ZodObject>(definition: AgentTool<S>) {
  return definition as unknown as AgentTool;
}

function relative(absolute: string) {
  if (absolute === WORKSPACE) {
    return ".";
  }
  return absolute.slice(WORKSPACE.length + 1);
}

const pathField = z
  .string()
  .min(1)
  .describe("Path relative to the app root, e.g. src/App.tsx");

export const agentTools: AgentTool[] = [
  defineTool({
    name: "list_files",
    description:
      "List files in the project (recursively, ignoring node_modules, .git and build output). Use this first to understand the project structure.",
    schema: z.object({
      path: z
        .string()
        .default(".")
        .describe("Directory relative to the app root. Defaults to the root."),
      depth: z
        .number()
        .int()
        .min(1)
        .max(6)
        .default(3)
        .describe("How many directory levels to descend (1-6)."),
    }),
    mutates: false,
    async run({ path, depth }, ctx) {
      const absolute = resolveWorkspacePath(path);
      const prune = IGNORED_DIRS.map((dir) => `-name ${shellQuote(dir)}`).join(" -o ");
      const command =
        `find ${shellQuote(absolute)} -maxdepth ${depth} \\( ${prune} \\) -prune -o ` +
        `\\( -type d -printf '%p/\\n' -o -type f -printf '%p\\n' \\) | sort | head -n 500`;

      const result = await execInSandbox(ctx.sandbox, command, {
        signal: ctx.signal,
        timeoutMs: 20_000,
      });

      if (result.exitCode !== 0) {
        return `Failed to list files: ${result.stderr || result.stdout}`;
      }

      const lines = result.stdout
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const isDir = line.endsWith("/");
          const clean = isDir ? line.slice(0, -1) : line;
          const rel = relative(clean);
          return isDir ? `${rel}/` : rel;
        })
        .filter((line) => line !== "./");

      return lines.length > 0 ? lines.join("\n") : "(empty directory)";
    },
    summarize: ({ path }) => `Listed ${path}`,
  }),

  defineTool({
    name: "read_file",
    description:
      "Read a text file. Output is prefixed with line numbers (`N| `), which are NOT part of the file. Optionally read a line range for large files.",
    schema: z.object({
      path: pathField,
      start_line: z.number().int().min(1).optional().describe("First line (1-based)."),
      end_line: z.number().int().min(1).optional().describe("Last line (inclusive)."),
    }),
    mutates: false,
    async run({ path, start_line, end_line }, ctx) {
      const content = await ctx.sandbox.files.read(resolveWorkspacePath(path));
      if (content.length === 0) {
        return "(empty file)";
      }
      return withLineNumbers(content, start_line ?? 1, end_line);
    },
    summarize: ({ path }) => `Read ${path}`,
  }),

  defineTool({
    name: "write_file",
    description:
      "Create a new file or completely overwrite an existing one. Always pass the FULL file contents. Prefer edit_file for small changes to existing files.",
    schema: z.object({
      path: pathField,
      content: z.string().describe("Complete file contents."),
    }),
    mutates: true,
    async run({ path, content }, ctx) {
      const absolute = resolveWorkspacePath(path);
      if (absolute === WORKSPACE) {
        return "Cannot write to the workspace root.";
      }
      await ctx.sandbox.files.write(absolute, content);
      ctx.onMutate(path);
      return `Wrote ${path} (${content.split("\n").length} lines)`;
    },
    summarize: ({ path }) => `Wrote ${path}`,
  }),

  defineTool({
    name: "edit_file",
    description:
      "Edit an existing file by replacing an exact snippet. old_text must match the file exactly (including whitespace) and be unique unless replace_all is true. Do not include line-number prefixes from read_file.",
    schema: z.object({
      path: pathField,
      old_text: z.string().describe("Exact text to find."),
      new_text: z.string().describe("Replacement text."),
      replace_all: z.boolean().default(false),
    }),
    mutates: true,
    async run({ path, old_text, new_text, replace_all }, ctx) {
      const absolute = resolveWorkspacePath(path);
      const original = await ctx.sandbox.files.read(absolute);
      const result = applyEdit(original, old_text, new_text, replace_all);

      if (!result.ok) {
        throw new Error(result.error);
      }

      await ctx.sandbox.files.write(absolute, result.content);
      ctx.onMutate(path);
      return `Edited ${path} (${result.replacements} replacement${result.replacements === 1 ? "" : "s"})`;
    },
    summarize: ({ path }) => `Edited ${path}`,
  }),

  defineTool({
    name: "delete_file",
    description: "Delete a file or folder.",
    schema: z.object({ path: pathField }),
    mutates: true,
    async run({ path }, ctx) {
      const absolute = resolveWorkspacePath(path);
      if (absolute === WORKSPACE) {
        return "Refusing to delete the workspace root.";
      }
      await ctx.sandbox.files.remove(absolute);
      ctx.onMutate(path);
      return `Deleted ${path}`;
    },
    summarize: ({ path }) => `Deleted ${path}`,
  }),

  defineTool({
    name: "search_files",
    description:
      "Search project source files for a regular expression (grep -E). Returns matching lines as path:line:text.",
    schema: z.object({
      pattern: z.string().min(1).describe("Extended regular expression."),
      path: z.string().default(".").describe("Directory to search in."),
      case_sensitive: z.boolean().default(true),
    }),
    mutates: false,
    async run({ pattern, path, case_sensitive }, ctx) {
      const absolute = resolveWorkspacePath(path);
      const excludes = IGNORED_DIRS.map((dir) => `--exclude-dir=${shellQuote(dir)}`).join(" ");
      const flags = case_sensitive ? "-rnIE" : "-rniIE";
      const command =
        `grep ${flags} ${excludes} --exclude=package-lock.json -e ${shellQuote(pattern)} ${shellQuote(absolute)} | head -n 200`;

      const result = await execInSandbox(ctx.sandbox, command, {
        signal: ctx.signal,
        timeoutMs: 20_000,
      });

      const output = result.stdout
        .split("\n")
        .filter(Boolean)
        .map((line) => (line.startsWith(WORKSPACE + "/") ? line.slice(WORKSPACE.length + 1) : line))
        .join("\n");

      return output || "No matches.";
    },
    summarize: ({ pattern }) => `Searched for "${pattern}"`,
  }),

  defineTool({
    name: "run_command",
    description:
      "Run a shell command in the app root (e.g. `npm install react-router-dom`, `npm run build`, `ls`). The Vite dev server is already running on port 5173 with hot reload — never start it yourself. Non-interactive only.",
    schema: z.object({
      command: z.string().min(1).describe("Shell command to run."),
      timeout_seconds: z
        .number()
        .int()
        .min(1)
        .max(MAX_COMMAND_TIMEOUT_MS / 1000)
        .default(60)
        .describe("Timeout in seconds (max 120)."),
    }),
    mutates: true,
    async run({ command, timeout_seconds }, ctx) {
      const policy = checkCommand(command);
      if (!policy.ok) {
        throw new Error(`Command blocked: ${policy.reason}`);
      }

      const result = await execInSandbox(ctx.sandbox, command, {
        signal: ctx.signal,
        timeoutMs: timeout_seconds * 1000,
      });

      if (!READ_ONLY_COMMAND.test(command.trim())) {
        ctx.onMutate(`$ ${command}`);
      }
      return formatExecResult(result);
    },
    summarize: ({ command }, output) => {
      const exit = /^exit code: (\d+)/.exec(output)?.[1];
      return exit && exit !== "0" ? `Ran \`${command}\` (exit ${exit})` : `Ran \`${command}\``;
    },
  }),
];

export function toLangChainTools(tools: AgentTool[]): StructuredToolInterface[] {
  return tools.map((definition) =>
    tool(async () => "", {
      name: definition.name,
      description: definition.description,
      schema: definition.schema,
    })
  );
}

export type ToolExecution = {
  ok: boolean;
  output: string;
  summary: string;
  mutated: boolean;
};

export async function executeTool(
  tools: AgentTool[],
  name: string,
  rawArgs: unknown,
  ctx: ToolContext
): Promise<ToolExecution> {
  const definition = tools.find((item) => item.name === name);

  if (!definition) {
    return {
      ok: false,
      output: `Unknown tool "${name}". Available tools: ${tools.map((t) => t.name).join(", ")}`,
      summary: `Unknown tool ${name}`,
      mutated: false,
    };
  }

  const parsed = definition.schema.safeParse(rawArgs ?? {});

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    return {
      ok: false,
      output: `Invalid arguments for ${name}: ${issues}`,
      summary: `Invalid arguments for ${name}`,
      mutated: false,
    };
  }

  let mutated = false;
  const trackedCtx: ToolContext = {
    ...ctx,
    onMutate: (path) => {
      mutated = true;
      ctx.onMutate(path);
    },
  };

  try {
    const output = await definition.run(parsed.data, trackedCtx);
    return {
      ok: true,
      output: truncate(output, ctx.outputLimit),
      summary: definition.summarize?.(parsed.data, output) ?? name,
      mutated,
    };
  } catch (error) {
    if (ctx.signal.aborted) {
      throw error;
    }

    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      output: `Error: ${truncate(message, ctx.outputLimit)}`,
      summary: `${definition.summarize?.(parsed.data, "") ?? name} failed`,
      mutated,
    };
  }
}
