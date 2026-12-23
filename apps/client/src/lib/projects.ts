import { apiFetch } from "@/lib/api"

export type ProjectChat = {
  id: string
  title: string
  createdAt: string
}

export type Project = {
  id: string
  name: string | null
  s3Key: string | null
  previewUrl: string | null
  sandboxId: string | null
  userId: string
  createdAt: string
  updatedAt: string
  chat: ProjectChat | null
}

export type MessagePart = {
  id: string
  name: string
  ok: boolean
  summary: string
}

export type ProjectMessage = {
  id: string
  role: string
  content: string
  parts?: MessagePart[] | null
  chatId: string
  createdAt: string
}

export type ProjectWithMessages = Project & {
  chat:
    | (ProjectChat & {
        messages: ProjectMessage[]
      })
    | null
}

export type ActiveRun = { runId: string; chatId: string }

export type ProjectSandbox = {
  sandboxId: string
  previewUrl: string | null
  restored: boolean
}

export function getProjectTitle(project: Project) {
  return project.chat?.title || project.name || "Untitled project"
}

export async function listProjects() {
  const data = await apiFetch<{ projects: Project[] }>("/projects")
  return data.projects
}

export async function getProject(id: string) {
  return apiFetch<{ project: ProjectWithMessages; activeRun: ActiveRun | null }>(
    `/projects/${id}`
  )
}

export async function ensureProjectSandbox(id: string) {
  return apiFetch<ProjectSandbox>(`/projects/${id}/sandbox`, {
    method: "POST",
  })
}

export async function createProject(input: {
  prompt: string
  name?: string
}) {
  const data = await apiFetch<{ project: ProjectWithMessages; runId: string }>(
    "/projects",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  )
  return data.project
}

export async function createProjectMessage(
  projectId: string,
  content: string
) {
  return apiFetch<{
    message: ProjectMessage
    runId: string
  }>(`/projects/${projectId}/messages`, {
    method: "POST",
    body: JSON.stringify({ content }),
  })
}

export async function cancelProjectRun(projectId: string, runId: string) {
  return apiFetch<{ ok: boolean }>(
    `/projects/${projectId}/runs/${runId}/cancel`,
    { method: "POST" }
  )
}
