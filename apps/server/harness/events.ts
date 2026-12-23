export type RunStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

export type ToolPart = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
};

export type RunEventPayload =
  | { type: "run.started"; projectId: string; chatId: string }
  | { type: "status"; message: string }
  | { type: "sandbox.ready"; sandboxId: string; previewUrl: string | null }
  | { type: "text.delta"; text: string }
  | { type: "tool.started"; id: string; name: string; args: Record<string, unknown> }
  | { type: "tool.finished"; id: string; name: string; ok: boolean; summary: string }
  | { type: "verify.started"; command: string }
  | { type: "verify.finished"; ok: boolean; output: string }
  | {
      type: "run.finished";
      status: RunStatus;
      message?: unknown;
      error?: string;
    };

export type RunEvent = RunEventPayload & {
  runId: string;
  seq: number;
  ts: number;
};

type Listener = (event: RunEvent) => void;

const BUFFER_LIMIT = 2_000;

export class RunEventStream {
  readonly runId: string;
  private events: RunEvent[] = [];
  private listeners = new Set<Listener>();
  private seq = 0;
  private closed = false;

  constructor(runId: string) {
    this.runId = runId;
  }

  get isClosed() {
    return this.closed;
  }

  emit(payload: RunEventPayload) {
    if (this.closed) {
      return;
    }

    const event = {
      ...payload,
      runId: this.runId,
      seq: ++this.seq,
      ts: Date.now(),
    } as RunEvent;

    this.events.push(event);
    if (this.events.length > BUFFER_LIMIT) {
      this.events.splice(0, this.events.length - BUFFER_LIMIT);
    }

    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        console.error("[events] listener failed", error);
      }
    }

    if (payload.type === "run.finished") {
      this.closed = true;
      this.listeners.clear();
    }
  }

  replay(afterSeq = 0) {
    return this.events.filter((event) => event.seq > afterSeq);
  }

  subscribe(listener: Listener, afterSeq = 0) {
    for (const event of this.replay(afterSeq)) {
      listener(event);
    }

    if (this.closed) {
      return () => {};
    }

    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
