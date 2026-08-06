import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { PromptBox } from "@/components/PromptBox"
import {
  createProjectMessage,
  getProject,
  getProjectTitle,
  type ProjectMessage,
  type ProjectWithMessages,
} from "@/lib/projects"
import { useProjects } from "@/projects/ProjectsContext"

export function ProjectChatPage() {
  const { projectId } = useParams()
  const { refreshProjects } = useProjects()
  const [project, setProject] = useState<ProjectWithMessages | null>(null)
  const [messages, setMessages] = useState<ProjectMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [sending, setSending] = useState(false)

  useEffect(() => {
    async function load() {
      if (!projectId) {
        return
      }

      setLoading(true)
      setError("")

      try {
        const data = await getProject(projectId)
        setProject(data)
        setMessages(data.chat?.messages || [])
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load project")
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [projectId])

  async function handleSubmit(content: string) {
    if (!projectId) {
      return
    }

    setSending(true)
    setError("")

    try {
      const data = await createProjectMessage(projectId, content)
      setMessages((current) => [
        ...current,
        data.message,
        data.assistantMessage,
      ])
      await refreshProjects()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message")
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading project...
      </div>
    )
  }

  if (!project) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-destructive">
        {error || "Project not found"}
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="border-b px-4 py-3">
        <h1 className="font-heading text-lg font-semibold">
          {getProjectTitle(project)}
        </h1>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={
              message.role === "user"
                ? "ml-auto max-w-[80%] rounded-2xl bg-primary px-4 py-2 text-sm text-primary-foreground"
                : "mr-auto max-w-[80%] rounded-2xl bg-muted px-4 py-2 text-sm"
            }
          >
            {message.content}
          </div>
        ))}
      </div>

      <div className="flex justify-center px-4 py-6">
        <PromptBox
          placeholder="Ask Brick to edit this project..."
          onSubmit={handleSubmit}
        />
      </div>

      {sending ? (
        <p className="pb-4 text-center text-sm text-muted-foreground">
          Agent is thinking...
        </p>
      ) : null}
      {error ? (
        <p className="pb-4 text-center text-sm text-destructive">{error}</p>
      ) : null}
    </div>
  )
}
