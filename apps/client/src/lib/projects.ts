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

export type ProjectMessage = {
  id: string
  role: string
  content: string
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

export function getProjectTitle(project: Project) {
  return project.chat?.title || project.name || "Untitled project"
}

export async function listProjects() {
  const data = await apiFetch<{ projects: Project[] }>("/projects")
  return data.projects
}

export async function getProject(id: string) {
  const data = await apiFetch<{ project: ProjectWithMessages }>(
    `/projects/${id}`
  )
  return data.project
}

export async function createProject(input: {
  prompt: string
  name?: string
}) {
  const data = await apiFetch<{ project: ProjectWithMessages }>("/projects", {
    method: "POST",
    body: JSON.stringify(input),
  })
  return data.project
}

export async function createProjectMessage(
  projectId: string,
  content: string
) {
  const data = await apiFetch<{
    message: ProjectMessage
    assistantMessage: ProjectMessage
  }>(`/projects/${projectId}/messages`, {
    method: "POST",
    body: JSON.stringify({ content }),
  })

  return data
}
