import type { RunEvent } from "@/lib/runStream"

export type LiveTool = {
  id: string
  name: string
  label: string
  state: "running" | "ok" | "error"
}

export type LiveRun = {
  runId: string
  status: string
  text: string
  tools: LiveTool[]
  verify: null | { state: "running" | "ok" | "error"; output?: string }
}

export function createLiveRun(runId: string): LiveRun {
  return { runId, status: "Starting…", text: "", tools: [], verify: null }
}

function str(value: unknown) {
  return typeof value === "string" ? value : ""
}

export function describeTool(name: string, args: Record<string, unknown>) {
  const path = str(args.path)

  switch (name) {
    case "list_files":
      return "Exploring project files"
    case "read_file":
      return `Reading ${path}`
    case "write_file":
      return `Writing ${path}`
    case "edit_file":
      return `Editing ${path}`
    case "delete_file":
      return `Deleting ${path}`
    case "search_files":
      return `Searching for "${str(args.pattern)}"`
    case "run_command":
      return `Running ${str(args.command)}`
    default:
      return name
  }
}

export function reduceLiveRun(run: LiveRun, event: RunEvent): LiveRun {
  switch (event.type) {
    case "status":
      return { ...run, status: event.message }
    case "text.delta":
      return { ...run, text: run.text + event.text }
    case "tool.started":
      return {
        ...run,
        tools: [
          ...run.tools,
          {
            id: event.id,
            name: event.name,
            label: describeTool(event.name, event.args),
            state: "running",
          },
        ],
      }
    case "tool.finished":
      return {
        ...run,
        tools: run.tools.map((tool) =>
          tool.id === event.id
            ? { ...tool, state: event.ok ? "ok" : "error" }
            : tool
        ),
      }
    case "verify.started":
      return { ...run, verify: { state: "running" } }
    case "verify.finished":
      return {
        ...run,
        verify: { state: event.ok ? "ok" : "error", output: event.output },
      }
    default:
      return run
  }
}
