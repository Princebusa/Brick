import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"
import { useParams } from "react-router-dom"
import { ChatPanel } from "@/components/project-chat/ChatPanel"
import { PanelResizeHandle } from "@/components/project-chat/PanelResizeHandle"
import { WorkspacePanel } from "@/components/project-chat/WorkspacePanel"
import { useSandboxFiles } from "@/hooks/useSandboxFiles"
import {
  createProjectMessage,
  getProject,
  getProjectTitle,
  type ProjectMessage,
  type ProjectWithMessages,
} from "@/lib/projects"
import { useProjects } from "@/projects/ProjectsContext"

const MIN_CHAT_PCT = 24
const MAX_CHAT_PCT = 48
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
  const [iframeKey, setIframeKey] = useState(0)
  const layoutRef = useRef<HTMLDivElement>(null)
  const files = useSandboxFiles(projectId, Boolean(project?.sandboxId))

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
      await files.refreshTree()
      if (files.selectedPath) {
        await files.openFile(files.selectedPath)
      }
      setIframeKey((value) => value + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message")
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="flex h-full flex-1 items-center justify-center bg-[#0c0c0c] text-sm text-zinc-500">
        Loading project...
      </div>
    )
  }

  if (!project) {
    return (
      <div className="flex h-full flex-1 items-center justify-center bg-[#0c0c0c] text-sm text-red-400">
        {error || "Project not found"}
      </div>
    )
  }

  return (
    <div
      ref={layoutRef}
      className="flex h-full min-h-0 flex-1 overflow-hidden bg-[#111111]"
    >
      <div
        className="h-full min-h-0 shrink-0 overflow-hidden"
        style={{ width: `${chatWidthPct}%` }}
      >
        <ChatPanel
          title={getProjectTitle(project)}
          messages={messages}
          sending={sending}
          error={error}
          onSubmit={handleSubmit}
        />
      </div>

      <PanelResizeHandle
        dragging={dragging}
        onPointerDown={startDragging}
      />

      <WorkspacePanel
        tab={rightTab}
        onTabChange={setRightTab}
        previewUrl={project.previewUrl}
        sandboxId={project.sandboxId}
        iframeKey={iframeKey}
        onRefreshPreview={() => setIframeKey((value) => value + 1)}
        files={files}
      />
    </div>
  )
}
