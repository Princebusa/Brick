import { useEffect, useRef } from "react"
import { cn } from "@/lib/utils"
import type { ProjectMessage } from "@/lib/projects"
import { ChatComposer } from "@/components/project-chat/ChatComposer"

type ChatPanelProps = {
  title: string
  messages: ProjectMessage[]
  sending: boolean
  error: string
  onSubmit: (content: string) => void | Promise<void>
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

export function ChatPanel({
  title,
  messages,
  sending,
  error,
  onSubmit,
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

    if (distanceFromBottom < 120) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
    }
  }, [messages, sending])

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
          {messages.length === 0 ? (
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
                <p
                  className={cn(
                    "mt-1.5 text-[11px] text-zinc-600",
                    isUser ? "text-left" : "text-left"
                  )}
                >
                  {formatTime(message.createdAt)}
                </p>
              </article>
            )
          })}

          {sending ? (
            <div className="flex items-center gap-2 text-sm text-zinc-500">
              <span className="inline-flex gap-1">
                <span className="size-1.5 animate-pulse rounded-full bg-zinc-500" />
                <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:150ms]" />
                <span className="size-1.5 animate-pulse rounded-full bg-zinc-500 [animation-delay:300ms]" />
              </span>
              Brick is working…
            </div>
          ) : null}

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
          placeholder="Ask Brick..."
          disabled={sending}
          onSubmit={onSubmit}
        />
      </div>
    </section>
  )
}
