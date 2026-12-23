import { describe, expect, test } from "bun:test";
import { AIMessageChunk, type BaseMessage } from "@langchain/core/messages";
import type { Sandbox } from "e2b";
import { runAgentLoop, RunCancelledError, type ToolCallingModel } from "../harness/agentLoop";
import type { RunEventPayload } from "../harness/events";
import { agentTools } from "../harness/tools";
import { WORKSPACE } from "../orchestrator/sandboxFs";

type ScriptedTurn = {
  text?: string;
  calls?: { name: string; args: Record<string, unknown> }[];
};

function fakeModel(turns: ScriptedTurn[], seen: BaseMessage[][] = []): ToolCallingModel {
  let index = 0;
  return {
    bindTools() {
      return {
        async stream(messages: BaseMessage[]) {
          seen.push([...messages]);
          const turn = turns[index++] ?? { text: "done" };
          async function* generate() {
            if (turn.text) {
              for (const piece of turn.text.match(/.{1,5}/gs) ?? []) {
                yield new AIMessageChunk({ content: piece });
              }
            }
            if (turn.calls?.length) {
              yield new AIMessageChunk({
                content: "",
                tool_calls: turn.calls.map((call, i) => ({
                  id: `t${index}_${i}`,
                  name: call.name,
                  args: call.args,
                  type: "tool_call" as const,
                })),
              });
            }
          }
          return generate();
        },
      } as never;
    },
  };
}

function fakeSandbox(
  files: Record<string, string>,
  commandHandler: (cmd: string) => { exitCode: number; stdout?: string; stderr?: string } = () => ({
    exitCode: 0,
  })
) {
  const store = new Map(Object.entries(files).map(([k, v]) => [`${WORKSPACE}/${k}`, v]));
  const commands: string[] = [];

  const sandbox = {
    files: {
      async read(path: string) {
        const value = store.get(path);
        if (value === undefined) {
          throw new Error(`File not found: ${path}`);
        }
        return value;
      },
      async write(path: string, content: string) {
        store.set(path, content);
      },
      async remove(path: string) {
        store.delete(path);
      },
    },
    commands: {
      async run(cmd: string) {
        commands.push(cmd);
        if (cmd.startsWith("find .")) {
          return {
            exitCode: 0,
            stdout: [...store.keys()].map((k) => k.slice(WORKSPACE.length + 1)).join("\n"),
            stderr: "",
          };
        }
        const result = commandHandler(cmd);
        return { stdout: "", stderr: "", ...result };
      },
    },
  } as unknown as Sandbox;

  return { sandbox, store, commands };
}

const options = {
  maxSteps: 10,
  maxRepairs: 1,
  verifyCommand: "npm run build",
  outputLimit: 5_000,
  historyMessages: 10,
};

describe("runAgentLoop", () => {
  test("answers without tools and skips verification when nothing changed", async () => {
    const { sandbox, commands } = fakeSandbox({ "package.json": "{}" });
    const events: RunEventPayload[] = [];

    const result = await runAgentLoop({
      sandbox,
      model: fakeModel([{ text: "Hello there" }]),
      tools: agentTools,
      prompt: "hi",
      history: [],
      signal: new AbortController().signal,
      emit: (event) => events.push(event),
      options,
    });

    expect(result.text).toBe("Hello there");
    expect(result.mutated).toBe(false);
    expect(commands).not.toContain("npm run build");
    expect(events.some((e) => e.type === "text.delta")).toBe(true);
  });

  test("edits files, verifies the build and returns a summary", async () => {
    const { sandbox, store, commands } = fakeSandbox({
      "src/App.tsx": "export default function App() { return <h1>Old</h1> }",
    });
    const events: RunEventPayload[] = [];

    const result = await runAgentLoop({
      sandbox,
      model: fakeModel([
        { calls: [{ name: "read_file", args: { path: "src/App.tsx" } }] },
        {
          calls: [
            {
              name: "edit_file",
              args: { path: "src/App.tsx", old_text: "<h1>Old</h1>", new_text: "<h1>New</h1>" },
            },
          ],
        },
        { text: "- Updated the heading" },
      ]),
      tools: agentTools,
      prompt: "change heading",
      history: [],
      signal: new AbortController().signal,
      emit: (event) => events.push(event),
      options,
    });

    expect(store.get(`${WORKSPACE}/src/App.tsx`)).toContain("<h1>New</h1>");
    expect(result.mutated).toBe(true);
    expect(result.verified).toBe(true);
    expect(result.parts.map((p) => p.name)).toEqual(["read_file", "edit_file"]);
    expect(commands).toContain("npm run build");
    expect(events.find((e) => e.type === "verify.finished")).toMatchObject({ ok: true });
  });

  test("feeds build errors back to the model for a repair round", async () => {
    let builds = 0;
    const { sandbox } = fakeSandbox({ "src/a.ts": "x" }, (cmd) => {
      if (cmd === "npm run build") {
        builds++;
        return builds === 1
          ? { exitCode: 1, stderr: "src/a.ts(1,1): error TS2304: Cannot find name 'x'." }
          : { exitCode: 0 };
      }
      return { exitCode: 0 };
    });
    const seen: BaseMessage[][] = [];

    const result = await runAgentLoop({
      sandbox,
      model: fakeModel(
        [
          { calls: [{ name: "write_file", args: { path: "src/a.ts", content: "x" } }] },
          { text: "done v1" },
          { calls: [{ name: "write_file", args: { path: "src/a.ts", content: "export {}" } }] },
          { text: "fixed" },
        ],
        seen
      ),
      tools: agentTools,
      prompt: "make a",
      history: [],
      signal: new AbortController().signal,
      emit: () => {},
      options,
    });

    expect(builds).toBe(2);
    expect(result.verified).toBe(true);
    expect(result.text).toBe("fixed");
    const repairPrompt = seen[2]?.at(-1);
    expect(String(repairPrompt?.content)).toContain("TS2304");
  });

  test("reports tool errors to the model instead of crashing", async () => {
    const { sandbox } = fakeSandbox({});
    const seen: BaseMessage[][] = [];

    const result = await runAgentLoop({
      sandbox,
      model: fakeModel(
        [
          { calls: [{ name: "read_file", args: { path: "missing.ts" } }] },
          { calls: [{ name: "run_command", args: { command: "npm run dev" } }] },
          { calls: [{ name: "nope", args: {} }] },
          { text: "ok" },
        ],
        seen
      ),
      tools: agentTools,
      prompt: "x",
      history: [],
      signal: new AbortController().signal,
      emit: () => {},
      options,
    });

    expect(result.text).toBe("ok");
    expect(result.parts.every((p) => !p.ok)).toBe(true);
    expect(String(seen[2]?.at(-1)?.content)).toContain("Command blocked");
  });

  test("stops when cancelled", async () => {
    const { sandbox } = fakeSandbox({});
    const controller = new AbortController();
    controller.abort();

    await expect(
      runAgentLoop({
        sandbox,
        model: fakeModel([{ text: "never" }]),
        tools: agentTools,
        prompt: "x",
        history: [],
        signal: controller.signal,
        emit: () => {},
        options,
      })
    ).rejects.toBeInstanceOf(RunCancelledError);
  });

  test("passes conversation history (with actions) to the model", async () => {
    const { sandbox } = fakeSandbox({ "src/App.tsx": "export default () => null" });
    const seen: BaseMessage[][] = [];

    const result = await runAgentLoop({
      sandbox,
      model: fakeModel([{ text: "Yes, you asked me to create a todo app." }], seen),
      tools: agentTools,
      prompt: "do you have context about my past questions?",
      history: [
        { role: "user", content: "create todo app" },
        {
          role: "assistant",
          content: "I built the Todo app.",
          actions: ["Wrote src/components/TodoApp.tsx"],
        },
      ],
      signal: new AbortController().signal,
      emit: () => {},
      options,
    });

    expect(result.text).toContain("todo app");

    const firstTurn = seen[0] ?? [];
    const contents = firstTurn.map((message) => String(message.content));
    // System prompt must establish that the history below is real memory.
    expect(contents[0]).toContain("Conversation memory");
    expect(contents).toContain("create todo app");
    expect(contents.some((c) => c.includes("Wrote src/components/TodoApp.tsx"))).toBe(true);
    expect(contents.at(-1)).toBe("do you have context about my past questions?");
    // Entry files are included in the snapshot so the model need not re-read them.
    expect(contents[0]).toContain("Key files — current contents");
    expect(contents[0]).toContain("export default () => null");
  });

  test("still verifies the build when the step limit runs out", async () => {
    const build = (cmd: string) =>
      cmd === "npm run build" ? { exitCode: 0 } : { exitCode: 0 };
    const { sandbox, commands } = fakeSandbox({ "src/a.ts": "x" }, build);

    const result = await runAgentLoop({
      sandbox,
      model: fakeModel([
        { calls: [{ name: "write_file", args: { path: "src/a.ts", content: "y" } }] },
        { calls: [{ name: "read_file", args: { path: "src/a.ts" } }] },
      ]),
      tools: agentTools,
      prompt: "change a",
      history: [],
      signal: new AbortController().signal,
      emit: () => {},
      options: { ...options, maxSteps: 2 },
    });

    expect(result.steps).toBe(2);
    expect(commands).toContain("npm run build");
    expect(result.verified).toBe(true);
    expect(result.text).toContain("step limit");
    expect(result.text).toContain("build passes");
  });

  test("respects the step limit", async () => {
    const { sandbox } = fakeSandbox({ "a.txt": "a" });
    const turns = Array.from({ length: 20 }, () => ({
      calls: [{ name: "read_file", args: { path: "a.txt" } }],
    }));

    const result = await runAgentLoop({
      sandbox,
      model: fakeModel(turns),
      tools: agentTools,
      prompt: "loop",
      history: [],
      signal: new AbortController().signal,
      emit: () => {},
      options: { ...options, maxSteps: 3 },
    });

    expect(result.steps).toBe(3);
    expect(result.text).toContain("step limit");
  });
});
