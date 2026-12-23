import { useEffect, useRef, useState } from "react"
import {
  AlertCircle,
  Check,
  ChevronRight,
  Hammer,
  Loader2,
  Square,
  Wrench,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { LiveRun } from "@/lib/liveRun"
import type { MessagePart, ProjectMessage } from "@/lib/projects"
import { ChatComposer } from "@/components/project-chat/ChatComposer"

type ChatPanelProps = {
  title: string
  messages: ProjectMessage[]
  run: LiveRun | null
  error: string
  onSubmit: (content: string) => void | Promise<void>
  onStop: () => void | Promise<void>
}

function formatTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ""
  }

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

function StateIcon({ state }: { state: "running" | "ok" | "error" }) {
  if (state === "running") {
    return <Loader2 className="size-3 shrink-0 animate-spin text-zinc-400" />
  }
  if (state === "ok") {
    return <Check className="size-3 shrink-0 text-emerald-400" />
  }
  return <AlertCircle className="size-3 shrink-0 text-amber-400" />
}

function ToolActivity({ parts }: { parts: MessagePart[] }) {
  const [open, setOpen] = useState(false)

  if (parts.length === 0) {
    return null
  }

  const edits = parts.filter((part) =>
    ["write_file", "edit_file", "delete_file"].includes(part.name)
  ).length

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-1 text-[11.5px] text-zinc-500 transition-colors hover:text-zinc-300"
      >
        <ChevronRight
          className={cn("size-3 transition-transform", open && "rotate-90")}
        />
        <Wrench className="size-3" />
        {parts.length} action{parts.length === 1 ? "" : "s"}
        {edits > 0 ? ` · ${edits} file change${edits === 1 ? "" : "s"}` : ""}
      </button>
      {open ? (
        <ul className="mt-1.5 space-y-1 border-l border-zinc-800 pl-3">
          {parts.map((part) => (
            <li
              key={part.id}
              className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-500"
            >
              <StateIcon state={part.ok ? "ok" : "error"} />
              <span className="truncate">{part.summary}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function LiveRunView({
  run,
  onStop,
}: {
  run: LiveRun
  onStop: () => void | Promise<void>
}) {
  const recentTools = run.tools.slice(-8)
  const hidden = run.tools.length - recentTools.length

  return (
    <article className="mr-2 animate-in fade-in duration-200">
      {run.tools.length > 0 ? (
        <ul className="mb-2 space-y-1 border-l border-zinc-800 pl-3">
          {hidden > 0 ? (
            <li className="text-[11px] text-zinc-600">
              +{hidden} earlier action{hidden === 1 ? "" : "s"}
            </li>
          ) : null}
          {recentTools.map((tool) => (
            <li
              key={tool.id}
              className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-500"
            >
              <StateIcon state={tool.state} />
              <span className="truncate">{tool.label}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {run.verify ? (
        <div className="mb-2 flex items-center gap-1.5 text-[11.5px] text-zinc-500">
          <Hammer className="size-3" />
          <span>
            {run.verify.state === "running"
              ? "Checking the build…"
              : run.verify.state === "ok"
                ? "Build passed"
                : "Build failed — fixing…"}
          </span>
          <StateIcon state={run.verify.state} />
        </div>
      ) : null}

      {run.text.trim() ? (
        <div className="text-[13.5px] leading-relaxed break-words whitespace-pre-wrap text-zinc-300">
          {run.text.trim()}
        </div>
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <span className="inline-flex gap-1">
            <span className="size-1.5 animate-pulse rounded-full bg-zinc-500" />
            <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:150ms]" />
            <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:300ms]" />
          </span>
          {run.status}
        </div>
        <button
          type="button"
          onClick={() => void onStop()}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-300 transition-colors hover:bg-zinc-800"
        >
          <Square className="size-3 fill-current" />
          Stop
        </button>
      </div>
    </article>
  )
}

export function ChatPanel({
  title,
  messages,
  run,
  error,
  onSubmit,
  onStop,
}: ChatPanelProps) {
  const endRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) {
      return
    }

    const distanceFromBottom =
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight

    if (distanceFromBottom < 160) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
    }
  }, [messages, run])

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden text-zinc-100">
      <header className="shrink-0  px-4 py-[10px]">
        <p className="capitalize truncate font-heading text-sm font-semibold tracking-tight text-white leading-none">
          {title}
        </p>
        <p className="mt-0.5 text-[12px] text-zinc-500 leading-none pt-[3px]">Chat</p>
      </header>

      <div
        ref={scrollerRef}
        className="chat-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
      >
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
          {messages.length === 0 && !run ? (
            <div className="rounded-xl border border-dashed border-zinc-700/80 bg-zinc-900/40 px-4 py-8 text-center">
              <p className="font-heading text-sm font-medium text-zinc-200">
                Start building
              </p>
              <p className="mt-1 text-sm text-zinc-500">
                Describe a change and Brick will update this project.
              </p>
            </div>
          ) : null}

          {messages.map((message) => {
            const isUser = message.role === "user"

            return (
              <article
                key={message.id}
                className={cn(
                  "animate-in fade-in slide-in-from-bottom-1 duration-200",
                  isUser ? "ml-4" : "mr-2"
                )}
              >
                {!isUser && message.parts?.length ? (
                  <ToolActivity parts={message.parts} />
                ) : null}
                <div
                  className={cn(
                    "rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed break-words whitespace-pre-wrap",
                    isUser
                      ? "bg-[#2a2a2a] text-zinc-100"
                      : "bg-transparent px-0 text-zinc-300"
                  )}
                >
                  {message.content}
                </div>
                <p className="mt-1.5 text-left text-[11px] text-zinc-600">
                  {formatTime(message.createdAt)}
                </p>
              </article>
            )
          })}

          {run ? <LiveRunView run={run} onStop={onStop} /> : null}

          {error ? (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          ) : null}

          <div ref={endRef} />
        </div>
      </div>

      <div className="shrink-0 border-t border-white/10 p-3">
        <ChatComposer
          placeholder={run ? "Brick is working…" : "Ask Brick..."}
          disabled={Boolean(run)}
          onSubmit={onSubmit}
        />
      </div>
    </section>
  )
}
