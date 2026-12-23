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
import { createLiveRun, reduceLiveRun, type LiveRun } from "@/lib/liveRun"
import {
  cancelProjectRun,
  createProjectMessage,
  ensureProjectSandbox,
  getProject,
  getProjectTitle,
  type ProjectMessage,
  type ProjectWithMessages,
} from "@/lib/projects"
import { subscribeToRun, type RunEvent } from "@/lib/runStream"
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
  const [sandboxReady, setSandboxReady] = useState(false)
  const [sandboxError, setSandboxError] = useState("")
  const [run, setRun] = useState<LiveRun | null>(null)
  const [chatWidthPct, setChatWidthPct] = useState(DEFAULT_CHAT_PCT)
  const [rightTab, setRightTab] = useState<RightTab>("preview")
  const [dragging, setDragging] = useState(false)
  const [iframeKey, setIframeKey] = useState(0)
  const layoutRef = useRef<HTMLDivElement>(null)
  const unsubscribeRef = useRef<(() => void) | null>(null)
  const files = useSandboxFiles(projectId, sandboxReady)
  const filesRef = useRef(files)

  useEffect(() => {
    filesRef.current = files
  })

  const handleRunEvent = useCallback(
    (event: RunEvent) => {
      if (event.type === "sandbox.ready") {
        setProject((current) =>
          current
            ? {
                ...current,
                sandboxId: event.sandboxId,
                previewUrl: event.previewUrl,
              }
            : current
        )
        setSandboxReady(true)
        setSandboxError("")
        return
      }

      if (event.type === "run.finished") {
        unsubscribeRef.current = null
        setRun(null)

        const message = event.message
        if (message) {
          setMessages((current) =>
            current.some((item) => item.id === message.id)
              ? current
              : [...current, message]
          )
        } else if (event.error) {
          setError(event.error)
        }

        void refreshProjects()
        void filesRef.current.refreshTree().then(() => {
          const selected = filesRef.current.selectedPath
          if (selected) {
            filesRef.current.openFile(selected)
          }
        })
        setIframeKey((value) => value + 1)
        return
      }

      setRun((current) => (current ? reduceLiveRun(current, event) : current))
    },
    [refreshProjects]
  )

  const attachToRun = useCallback(
    (id: string, runId: string) => {
      unsubscribeRef.current?.()
      setRun(createLiveRun(runId))
      unsubscribeRef.current = subscribeToRun(id, runId, handleRunEvent)
    },
    [handleRunEvent]
  )

  useEffect(() => {
    if (!projectId) {
      return
    }

    let cancelled = false
    const id = projectId

    async function load() {
      setLoading(true)
      setError("")
      setSandboxReady(false)
      setSandboxError("")
      setRun(null)

      try {
        const data = await getProject(id)
        if (cancelled) {
          return
        }
        setProject(data.project)
        setMessages(data.project.chat?.messages || [])
        if (data.activeRun) {
          attachToRun(id, data.activeRun.runId)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load project")
        }
        return
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }

      try {
        const sandbox = await ensureProjectSandbox(id)
        if (cancelled) {
          return
        }
        setProject((current) =>
          current
            ? {
                ...current,
                sandboxId: sandbox.sandboxId,
                previewUrl: sandbox.previewUrl,
              }
            : current
        )
        setSandboxReady(true)
      } catch (err) {
        if (!cancelled) {
          setSandboxError(
            err instanceof Error ? err.message : "Failed to start sandbox"
          )
        }
      }
    }

    void load()

    return () => {
      cancelled = true
      unsubscribeRef.current?.()
      unsubscribeRef.current = null
    }
  }, [projectId, attachToRun])

  const stopDragRef = useRef<(() => void) | null>(null)

  function startDragging(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(true)
    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"

    const onPointerMove = (moveEvent: PointerEvent) => {
      const layout = layoutRef.current
      if (!layout) {
        return
      }

      const rect = layout.getBoundingClientRect()
      const next = ((moveEvent.clientX - rect.left) / rect.width) * 100
      setChatWidthPct(Math.min(MAX_CHAT_PCT, Math.max(MIN_CHAT_PCT, next)))
    }

    const stop = () => {
      setDragging(false)
      document.body.style.cursor = ""
      document.body.style.userSelect = ""
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", stop)
      stopDragRef.current = null
    }

    window.addEventListener("pointermove", onPointerMove)
    window.addEventListener("pointerup", stop)
    stopDragRef.current = stop
  }

  useEffect(() => {
    return () => stopDragRef.current?.()
  }, [])

  async function handleSubmit(content: string) {
    if (!projectId || run) {
      return
    }

    setError("")

    try {
      const data = await createProjectMessage(projectId, content)
      setMessages((current) => [...current, data.message])
      attachToRun(projectId, data.runId)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message")
      throw err
    }
  }

  async function handleStop() {
    if (!projectId || !run) {
      return
    }

    setRun((current) => (current ? { ...current, status: "Stopping…" } : current))

    try {
      await cancelProjectRun(projectId, run.runId)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop")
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
          run={run}
          error={error}
          onSubmit={handleSubmit}
          onStop={handleStop}
        />
      </div>

      <PanelResizeHandle
        dragging={dragging}
        onPointerDown={startDragging}
      />

      <WorkspacePanel
        tab={rightTab}
        onTabChange={setRightTab}
        previewUrl={sandboxReady ? project.previewUrl : null}
        sandboxId={sandboxReady ? project.sandboxId : null}
        sandboxError={sandboxError}
        iframeKey={iframeKey}
        onRefreshPreview={() => setIframeKey((value) => value + 1)}
        files={files}
      />
    </div>
  )
}
