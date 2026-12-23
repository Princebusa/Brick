# Brick Agent Harness — Specification

Status: implemented (v2). This document describes how a user prompt becomes
edited code in a live sandbox, and the guarantees the harness provides.

## 1. Goals

1. A user prompt reliably produces a working app in the project sandbox.
2. The user sees progress live (text, tool activity, verification) instead of a
   blocking request.
3. Runs survive client disconnects/refreshes and can be cancelled.
4. One run per project at a time; no interleaved edits.
5. The agent verifies its own work (build/typecheck) and repairs failures.
6. Work is durable: every successful run is backed up to S3.

Non-goals (for now): multi-agent planning, cross-instance run distribution
(Redis), billing/quotas per user beyond rate limiting.

## 2. Architecture

```
client ──POST /projects/:id/messages──▶ routes/projects
                                             │ startRun()
                                             ▼
                                   harness/runManager  (lock, registry, events)
                                             │
                                             ▼
                                   harness/agentLoop   (LLM ⇄ tools loop)
                                      │            │
                         harness/tools/*      harness/verify
                                      │            │
                                      ▼            ▼
                                   E2B sandbox (/home/user/app, vite :5173)
client ◀──SSE GET /projects/:id/runs/:runId/events── runManager event bus
```

### 2.1 Run lifecycle

| Status      | Meaning                                              |
|-------------|------------------------------------------------------|
| `queued`    | Row created, lock acquired, not started yet          |
| `running`   | Agent loop executing                                 |
| `succeeded` | Assistant reply persisted                            |
| `failed`    | Unrecoverable error; error message persisted         |
| `cancelled` | User cancelled; partial reply persisted if any       |

Persisted in the `AgentRun` table. On server boot, any `queued`/`running` rows
are marked `failed` ("Server restarted") since in-memory state is lost.

### 2.2 Concurrency

- In-memory per-project lock (`Map<projectId, runId>`).
- Before acquiring, the DB is checked for a non-terminal run newer than the
  stale threshold (`AGENT_RUN_TIMEOUT_MS`); if present, the request gets
  `409 Conflict` with the active `runId` so the client can attach to it.

### 2.3 Events (SSE)

Every event is `{ type, runId, seq, ts, ...payload }`. Events are buffered per
run (ring buffer, 2,000 events) so a reconnecting client can replay from
`Last-Event-ID` / `?after=<seq>`.

| type             | payload                                        |
|------------------|------------------------------------------------|
| `run.started`    | `{ projectId, chatId }`                        |
| `status`         | `{ message }` (e.g. "Starting sandbox…")       |
| `text.delta`     | `{ text }`                                     |
| `tool.started`   | `{ id, name, args }`                           |
| `tool.finished`  | `{ id, name, ok, summary }`                    |
| `verify.started` | `{ command }`                                  |
| `verify.finished`| `{ ok, output }`                               |
| `run.finished`   | `{ status, message?: Message, error? }`        |

The stream closes after `run.finished`. A `: ping` comment is sent every 15s.

## 3. Agent loop

1. Ensure sandbox is running (spawn + restore from S3 if needed); extend its
   timeout.
2. Build context: system prompt + project snapshot (file tree, `package.json`)
   + compacted chat history + latest user message.
3. Loop up to `AGENT_MAX_STEPS` (default 25):
   - Stream the model response; forward text deltas.
   - If no tool calls → candidate final answer.
   - Execute tool calls sequentially; each result is truncated to
     `TOOL_OUTPUT_LIMIT` chars and fed back as a `ToolMessage`.
4. Verification: if any file was mutated during the run, run the verify
   command (default `npm run build`). On failure, append the (truncated) error
   output as a user message and continue the loop. At most
   `AGENT_MAX_REPAIRS` (default 2) repair rounds.
5. Persist assistant `Message` with `parts` (tool activity trace) and update
   the `AgentRun` row.
6. Back up the sandbox to S3 (fire-and-forget, errors logged).

Model calls retry up to 3 times with exponential backoff on transient errors
(429/5xx/network). Cancellation uses an `AbortSignal` checked between steps
and passed to model calls and commands.

### 3.1 Context management

- History keeps the most recent `AGENT_HISTORY_MESSAGES` (default 20)
  messages; older ones are dropped.
- Individual historical messages are capped at 4,000 chars.
- Assistant history also carries the persisted tool actions from that reply
  (`[Actions taken in that reply: …]` from `Message.parts`), so later turns
  know exactly which files were created/edited even if the text summary was
  truncated.
- The system prompt explicitly establishes this memory ("you have the full
  history above; never claim you have no context") — without it, smaller
  models answer meta questions about memory with a canned denial despite the
  history being in the prompt.
- The project snapshot additionally includes the current contents of the
  entry files (`src/App.tsx`, `src/main.tsx`, `src/index.css`, `src/App.css`,
  `index.html`), so the model rarely spends steps re-reading them.
- Tool outputs inside the current run are capped at `TOOL_OUTPUT_LIMIT`
  (default 12,000 chars), with a truncation notice.
- When the step limit (`AGENT_MAX_STEPS`, default 40) is exhausted, the build
  is still verified once and the partial result reported honestly.

## 4. Tools

All paths are relative to `/home/user/app` and validated by
`resolveWorkspacePath` (no escape outside the workspace).

| Tool           | Purpose                                                    |
|----------------|------------------------------------------------------------|
| `list_files`   | Recursive listing (depth-limited, ignores node_modules/…)  |
| `read_file`    | Read a file, optional `startLine`/`endLine`, line-numbered |
| `write_file`   | Create/overwrite full file                                 |
| `edit_file`    | Exact search/replace (must match exactly once unless `replaceAll`) |
| `delete_file`  | Delete file/folder (refuses workspace root)                |
| `search_files` | `grep -rn` across source files                             |
| `run_command`  | Shell command in workspace, timeout ≤ 120s, output capped  |

`run_command` blocks dev-server-killing and long-running commands
(`npm run dev`, `vite` without `build`, `rm -rf /`…) via a denylist; the
sandbox is isolated so this is a guard against agent mistakes, not a security
boundary.

## 5. HTTP API changes

- `POST /projects` → creates project + chat + first user message, starts a run
  in the background, returns `201 { project, runId }` immediately.
- `POST /projects/:id/messages` → persists the user message, starts a run,
  returns `202 { message, runId }`. `409` if a run is active.
- `GET /projects/:id/runs/active` → `{ run | null }`.
- `GET /projects/:id/runs/:runId/events` → SSE stream (replay with
  `?after=<seq>`). Terminal runs immediately emit a synthetic
  `run.finished`.
- `POST /projects/:id/runs/:runId/cancel` → `202`.

## 6. Production hardening

- Env validated at boot with zod (`config.ts`); fail fast with a clear list.
  `OPENROUTER_API_KEY` is canonical; `OPEN_ROUTER_API_KEY` is accepted as alias.
- Security headers, JSON body limit (1 MB), `trust proxy` for hosted envs.
- In-memory rate limits: auth (20/15 min/IP), agent runs (30/hour/user).
- Central error handler; no stack traces leak to clients.
- Graceful shutdown: stop accepting, cancel runs, mark them failed, disconnect
  Prisma.
- `onDelete: Cascade` on Chat/Message/AgentRun relations.
- CI: typecheck server, build client, run server unit tests.
