import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth";
import projectRoutes from "./routes/projects";

const app = express();

const CLIENT_URL = (process.env.CLIENT_URL || "").replace(/\/$/, "");

app.use(
  cors({
    origin: CLIENT_URL || true,
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/auth", authRoutes);
app.use("/projects", projectRoutes);

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
