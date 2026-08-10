import "dotenv/config";
import express from "express";
import { destroyProjectPod, spawnProjectPod } from "./spawn.js";

const app = express();
const PORT = Number(process.env.PORT) || 3100;

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/projects/:projectId/spawn", async (req, res) => {
  try {
    const projectId = req.params.projectId;
    console.log("projectId", projectId);
    if (!projectId) {
      res.status(400).json({ error: "projectId is required" });
      return;
    }

    const result = await spawnProjectPod(projectId);
    res.status(201).json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to spawn project pod",
    });
  }
});

app.delete("/projects/:projectId", async (req, res) => {
  try {
    const projectId = req.params.projectId;
    if (!projectId) {
      res.status(400).json({ error: "projectId is required" });
      return;
    }

    await destroyProjectPod(projectId);
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to destroy project pod",
    });
  }
});

const server = app.listen(PORT, () => {
  console.log(`Orchestrator listening on http://localhost:${PORT}`);
});

server.on("error", (err) => {
  console.error("Server error:", err);
  process.exit(1);
});
