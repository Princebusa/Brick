import { createServer } from "node:http";
import express from "express";
import { ensureWorkspace, WORKSPACE_DIR } from "./tools/fs";
import { initWs } from "./ws";

const PORT = Number(process.env.PORT) || 4000;

await ensureWorkspace();

const app = express();
const server = createServer(app);

initWs(server);

app.get("/health", (_req, res) => {
  res.json({ ok: true, workspace: WORKSPACE_DIR });
});

server.listen(PORT, () => {
  console.log(`Runner listening on http://localhost:${PORT}`);
  console.log(`Socket.IO path: /ws`);
  console.log(`Workspace: ${WORKSPACE_DIR}`);
});
