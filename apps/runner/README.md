# runner

In-pod Socket.IO service for a project's workspace. The main server connects here to read, write, and delete files inside the k8s pod (`1 project = 1 pod`).

## Run

```bash
bun install
bun run dev
```

## Env

| Variable | Default | Description |
|---|---|---|
| `PORT` | `4000` | HTTP / Socket.IO port |
| `WORKSPACE_DIR` | `/workspace` | Project files root (sandboxed) |
| `RUNNER_TOKEN` | _(empty)_ | If set, require token via `auth.token`, `Authorization: Bearer`, or `?token=` |

## Endpoints

- `GET /health` — liveness/readiness
- Socket.IO path `/ws` — file ops

## Events

Emit with an ack callback; responses include the same `id` when provided.

```ts
socket.emit("ping", { id: "1" }, console.log);
socket.emit("write", { id: "2", path: "src/App.tsx", content: "..." }, console.log);
socket.emit("delete", { id: "3", path: "src/App.tsx" }, console.log);
socket.emit("read", { id: "4", path: "src/App.tsx" }, console.log);
socket.emit("list", { id: "5", path: "." }, console.log);
```

Ack payloads: `pong`, `ok`, `file`, `files`, or `error`.
