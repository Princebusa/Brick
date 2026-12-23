import { API_URL } from "@/lib/api"
import type { ProjectMessage } from "@/lib/projects"

export type RunStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled"

type EventBase = { runId: string; seq: number; ts: number }

export type RunEvent = EventBase &
  (
    | { type: "run.started"; projectId: string; chatId: string }
    | { type: "status"; message: string }
    | { type: "sandbox.ready"; sandboxId: string; previewUrl: string | null }
    | { type: "text.delta"; text: string }
    | {
        type: "tool.started"
        id: string
        name: string
        args: Record<string, unknown>
      }
    | {
        type: "tool.finished"
        id: string
        name: string
        ok: boolean
        summary: string
      }
    | { type: "verify.started"; command: string }
    | { type: "verify.finished"; ok: boolean; output: string }
    | {
        type: "run.finished"
        status: RunStatus
        message?: ProjectMessage
        error?: string
      }
  )

const MAX_RECONNECTS = 5

/**
 * Subscribes to a run's server-sent events. Reconnects with replay from the
 * last received sequence number if the connection drops before the run ends.
 * Returns an unsubscribe function.
 */
export function subscribeToRun(
  projectId: string,
  runId: string,
  onEvent: (event: RunEvent) => void
) {
  const controller = new AbortController()
  let lastSeq = 0
  let finished = false

  async function connect(attempt: number): Promise<void> {
    const url = `${API_URL}/projects/${projectId}/runs/${runId}/events?after=${lastSeq}`

    try {
      const response = await fetch(url, {
        credentials: "include",
        headers: { Accept: "text/event-stream" },
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}))
        throw new Error(
          (data as { error?: string }).error || `Stream failed (${response.status})`
        )
      }

      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ""

      while (true) {
        const { value, done } = await reader.read()
        if (done) {
          break
        }

        buffer += value
        let boundary = buffer.indexOf("\n\n")

        while (boundary !== -1) {
          const raw = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          boundary = buffer.indexOf("\n\n")

          const data = raw
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart())
            .join("\n")

          if (!data) {
            continue
          }

          const event = JSON.parse(data) as RunEvent
          if (event.seq <= lastSeq && event.type !== "run.finished") {
            continue
          }
          lastSeq = Math.max(lastSeq, event.seq)
          onEvent(event)

          if (event.type === "run.finished") {
            finished = true
            controller.abort()
            return
          }
        }
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return
      }

      if (attempt >= MAX_RECONNECTS) {
        onEvent({
          type: "run.finished",
          runId,
          seq: lastSeq + 1,
          ts: Date.now(),
          status: "failed",
          error:
            error instanceof Error
              ? `Lost connection to the server: ${error.message}`
              : "Lost connection to the server",
        })
        return
      }
    }

    if (!finished && !controller.signal.aborted) {
      await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)))
      return connect(attempt + 1)
    }
  }

  void connect(0)

  return () => controller.abort()
}
