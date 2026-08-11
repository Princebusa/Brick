import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"
import { Code2, Eye } from "lucide-react"
import { useParams } from "react-router-dom"
import { PromptBox } from "@/components/PromptBox"
import { cn } from "@/lib/utils"
import {
  createProjectMessage,
  getProject,
  getProjectTitle,
  type ProjectMessage,
  type ProjectWithMessages,
} from "@/lib/projects"
import { useProjects } from "@/projects/ProjectsContext"

const MIN_CHAT_PCT = 22
const MAX_CHAT_PCT = 55
const DEFAULT_CHAT_PCT = 30

type RightTab = "preview" | "code"

export function ProjectChatPage() {
  const { projectId } = useParams()
  const { refreshProjects } = useProjects()
  const [project, setProject] = useState<ProjectWithMessages | null>(null)
  const [messages, setMessages] = useState<ProjectMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [sending, setSending] = useState(false)
  const [chatWidthPct, setChatWidthPct] = useState(DEFAULT_CHAT_PCT)
  const [rightTab, setRightTab] = useState<RightTab>("preview")
  const [dragging, setDragging] = useState(false)
  const layoutRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, sending])

  const onPointerMove = useCallback((event: PointerEvent) => {
    const layout = layoutRef.current
    if (!layout) {
      return
    }

    const rect = layout.getBoundingClientRect()
    const next = ((event.clientX - rect.left) / rect.width) * 100
    setChatWidthPct(Math.min(MAX_CHAT_PCT, Math.max(MIN_CHAT_PCT, next)))
  }, [])

  const stopDragging = useCallback(() => {
    setDragging(false)
    document.body.style.cursor = ""
    document.body.style.userSelect = ""
    window.removeEventListener("pointermove", onPointerMove)
    window.removeEventListener("pointerup", stopDragging)
  }, [onPointerMove])

  function startDragging(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(true)
    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
    window.addEventListener("pointermove", onPointerMove)
    window.addEventListener("pointerup", stopDragging)
  }

  useEffect(() => {
    return () => {
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", stopDragging)
    }
  }, [onPointerMove, stopDragging])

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
    <div ref={layoutRef} className="flex min-h-0 flex-1 overflow-hidden">
      <section
        className="flex min-h-0 flex-col border-r border-white/10 bg-[#111111] text-white"
        style={{ width: `${chatWidthPct}%` }}
      >
        <header className="shrink-0 border-b border-white/10 px-4 py-3">
          <p className="truncate font-heading text-sm font-semibold tracking-tight">
            {getProjectTitle(project)}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">Project chat</p>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <p className="text-sm text-zinc-500">
              Describe what you want to change. Brick will update this project.
            </p>
          ) : null}

          {messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                message.role === "user"
                  ? "ml-auto bg-white text-zinc-900"
                  : "mr-auto bg-white/10 text-zinc-100"
              )}
            >
              {message.content}
            </div>
          ))}

          {sending ? (
            <p className="text-sm text-zinc-500">Agent is thinking...</p>
          ) : null}
          {error ? <p className="text-sm text-red-400">{error}</p> : null}
          <div ref={messagesEndRef} />
        </div>

        <div className="shrink-0 border-t border-white/10 p-3">
          <PromptBox
            placeholder="Ask Brick to edit this project..."
            disabled={sending}
            onSubmit={handleSubmit}
            className="max-w-none border-white/10 bg-[#1a1a1a]"
          />
        </div>
      </section>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize chat panel"
        onPointerDown={startDragging}
        className={cn(
          "group relative z-10 w-1 shrink-0 cursor-col-resize bg-border transition-colors hover:bg-foreground/30",
          dragging && "bg-foreground/40"
        )}
      >
        <div className="absolute inset-y-0 -left-1 -right-1" />
      </div>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <div className="flex shrink-0 items-center gap-1 border-b px-3 py-2">
          <button
            type="button"
            onClick={() => setRightTab("preview")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              rightTab === "preview"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <Eye className="size-3.5" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => setRightTab("code")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              rightTab === "code"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <Code2 className="size-3.5" />
            Code
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          {rightTab === "preview" ? (
            project.previewUrl ? (
              <iframe
                title="Live preview"
                src={project.previewUrl}
                className="size-full border-0 bg-white"
              />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-2 px-6 text-center">
                <Eye className="size-8 text-muted-foreground/50" />
                <p className="font-heading text-base font-medium">
                  Live preview
                </p>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Preview will appear here once the project pod is running and a
                  preview URL is available.
                </p>
              </div>
            )
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-2 px-6 text-center">
              <Code2 className="size-8 text-muted-foreground/50" />
              <p className="font-heading text-base font-medium">Code</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Project files will show here. File explorer and editor come
                next.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
