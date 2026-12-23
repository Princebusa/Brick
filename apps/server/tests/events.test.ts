import { describe, expect, test } from "bun:test";
import { RunEventStream, type RunEvent } from "../harness/events";
import { FixedWindowLimiter } from "../lib/rateLimit";

describe("RunEventStream", () => {
  test("replays buffered events and streams new ones", () => {
    const stream = new RunEventStream("run1");
    stream.emit({ type: "status", message: "a" });
    stream.emit({ type: "status", message: "b" });

    const seen: RunEvent[] = [];
    const unsubscribe = stream.subscribe((event) => seen.push(event), 1);
    stream.emit({ type: "text.delta", text: "hi" });
    unsubscribe();
    stream.emit({ type: "text.delta", text: "ignored" });

    expect(seen.map((event) => event.seq)).toEqual([2, 3]);
    expect(seen[0]?.runId).toBe("run1");
  });

  test("closes after run.finished", () => {
    const stream = new RunEventStream("run2");
    stream.emit({ type: "run.finished", status: "succeeded" });
    stream.emit({ type: "status", message: "late" });

    expect(stream.isClosed).toBe(true);
    expect(stream.replay()).toHaveLength(1);

    const seen: RunEvent[] = [];
    stream.subscribe((event) => seen.push(event));
    expect(seen).toHaveLength(1);
  });
});

describe("FixedWindowLimiter", () => {
  test("limits within a window and resets after", () => {
    const limiter = new FixedWindowLimiter(2, 1_000);
    expect(limiter.hit("k", 0).allowed).toBe(true);
    expect(limiter.hit("k", 10).allowed).toBe(true);
    expect(limiter.hit("k", 20).allowed).toBe(false);
    expect(limiter.hit("other", 20).allowed).toBe(true);
    expect(limiter.hit("k", 1_001).allowed).toBe(true);
  });
});
