import { CommandExitError, TimeoutError, type Sandbox } from "e2b";
import { WORKSPACE } from "../orchestrator/sandboxFs";

export type ExecResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
};

export async function execInSandbox(
  sandbox: Sandbox,
  command: string,
  opts: { timeoutMs?: number; signal?: AbortSignal; cwd?: string } = {}
): Promise<ExecResult> {
  try {
    const result = await sandbox.commands.run(command, {
      cwd: opts.cwd ?? WORKSPACE,
      timeoutMs: opts.timeoutMs ?? 60_000,
      signal: opts.signal,
    });

    return {
      exitCode: result.exitCode,
      stdout: result.stdout,
      stderr: result.stderr,
      timedOut: false,
    };
  } catch (error) {
    if (error instanceof CommandExitError) {
      return {
        exitCode: error.exitCode,
        stdout: error.stdout,
        stderr: error.stderr || error.error || "",
        timedOut: false,
      };
    }

    if (error instanceof TimeoutError) {
      return {
        exitCode: 124,
        stdout: "",
        stderr: `Command timed out after ${opts.timeoutMs ?? 60_000}ms`,
        timedOut: true,
      };
    }

    throw error;
  }
}

export function formatExecResult(result: ExecResult) {
  const parts = [`exit code: ${result.exitCode}`];

  if (result.stdout.trim()) {
    parts.push(`stdout:\n${result.stdout.trimEnd()}`);
  }

  if (result.stderr.trim()) {
    parts.push(`stderr:\n${result.stderr.trimEnd()}`);
  }

  return parts.join("\n\n");
}
