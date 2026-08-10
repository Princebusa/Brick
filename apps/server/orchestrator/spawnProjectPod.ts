const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || "http://localhost:3100";

export async function spawnProjectPod(projectId: string) {
  const res = await fetch(`${ORCHESTRATOR_URL}/projects/${projectId}/spawn`, {
    method: "POST",
    headers: { "content-type": "application/json" },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Orchestrator spawn failed (${res.status}): ${body}`);
  }

  return res.json() as Promise<{
    projectId: string;
    name: string;
    namespace: string;
    runnerUrl: string;
    previewUrl: string;
  }>;
}

export async function destroyProjectPod(projectId: string) {
  const res = await fetch(`${ORCHESTRATOR_URL}/projects/${projectId}`, {
    method: "DELETE",
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Orchestrator destroy failed (${res.status}): ${body}`);
  }

  return res.json() as Promise<{ ok: boolean }>;
}
