# Brick

Brick is an AI web-app builder: describe an app in plain language and an agent
builds it inside an isolated sandbox with a live preview.

## Architecture

```
apps/
  client/   Vite + React dashboard (chat, live preview, code viewer)
  server/   Bun + Express API, agent harness, sandbox orchestration
packages/
  db/       Prisma schema, migrations and client (Postgres / Neon)
```

- **Sandboxes**: each project gets an [E2B](https://e2b.dev) sandbox built from
  the `brick-react` template (Vite dev server on port 5173). Workspaces are
  backed up to S3 after every agent run and before the sandbox times out, and
  restored automatically when a project is reopened.
- **Agent harness** (`apps/server/harness`): a streaming tool-calling loop over
  OpenRouter with file, search and shell tools, automatic build verification
  with repair rounds, cancellation, per-project locking and run persistence.
  See [`docs/SPEC-agent-harness.md`](docs/SPEC-agent-harness.md).
- **Realtime**: runs execute in the background; the client follows them over
  Server-Sent Events and can re-attach after a refresh.

## Getting started

Requirements: [Bun](https://bun.sh) 1.3+, a Postgres database, an E2B API key,
an OpenRouter API key, and (recommended) an S3 bucket.

```sh
bun install

# Configure the server
cp apps/server/.env.example apps/server/.env   # then fill in the values

# Configure the database package (prisma reads DATABASE_URL from here)
echo 'DATABASE_URL="postgresql://..."' > packages/db/.env

bun run db:generate
bun run db:migrate

bun run dev        # client on :5173, server on :3000
```

The client reads `VITE_API_URL` (defaults to `http://localhost:3000`).

## Scripts

| Command               | What it does                                  |
|-----------------------|-----------------------------------------------|
| `bun run dev`         | Run client and server in watch mode           |
| `bun run build`       | Build all apps                                |
| `bun run test`        | Run unit tests                                |
| `bun run check-types` | Typecheck                                     |
| `bun run db:migrate`  | Apply pending Prisma migrations               |

## Deployment

- **Server**: `docker build -f apps/server/Dockerfile -t brick-server .` from
  the repo root. The container applies migrations on start and exposes
  `/health` (liveness) and `/ready` (database check). Run a single instance:
  run state, locks and event streams are held in memory.
- **Client**: deploy `apps/client` as a static site (see `vercel.json`) with
  `VITE_API_URL` pointing to the server. When the client is served over HTTPS,
  set the server's `CLIENT_URL` to that origin so auth cookies use
  `SameSite=None; Secure`.

## Configuration

All server settings are validated at boot; see
[`apps/server/.env.example`](apps/server/.env.example) for the full list,
including agent tuning knobs (`AGENT_MAX_STEPS`, `AGENT_VERIFY_COMMAND`, …).
