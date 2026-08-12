import { apiFetch } from "@/lib/api"

export type SandboxFileEntry = {
  name: string
  type: "file" | "directory"
}

export function joinSandboxPath(parent: string, name: string) {
  if (!parent || parent === ".") {
    return name
  }

  return `${parent.replace(/\/+$/, "")}/${name}`
}

export async function listProjectFiles(
  projectId: string,
  path = "."
) {
  const data = await apiFetch<{
    path: string
    entries: SandboxFileEntry[]
  }>(`/projects/${projectId}/files?path=${encodeURIComponent(path)}`)

  return data.entries
}

export async function readProjectFile(projectId: string, path: string) {
  const data = await apiFetch<{ path: string; content: string }>(
    `/projects/${projectId}/files/content?path=${encodeURIComponent(path)}`
  )

  return data.content
}
