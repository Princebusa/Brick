import { Sandbox } from "e2b";

const DEFAULT_TIMEOUT_MS = 60 * 60 * 1000;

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

  return {
    sandboxId: sandbox.sandboxId,
  };
}

export async function destroySandbox(sandboxId: string) {
  await Sandbox.kill(sandboxId);
}
