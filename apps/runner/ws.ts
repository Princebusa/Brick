import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import {
  deleteWorkspacePath,
  listWorkspacePath,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./tools/fs";

const RUNNER_TOKEN = process.env.RUNNER_TOKEN || "";

type AckPayload =
  | { type: "pong"; id?: string }
  | { type: "ok"; id?: string; path?: string }
  | { type: "file"; id?: string; path: string; content: string }
  | {
      type: "files";
      id?: string;
      path: string;
      entries: Array<{ name: string; type: "file" | "directory" }>;
    }
  | { type: "error"; id?: string; error: string };

type Ack = (payload: AckPayload) => void;

function reply(ack: Ack | undefined, payload: AckPayload) {
  if (typeof ack === "function") {
    ack(payload);
  }
}

function getToken(socket: Socket) {
  const authToken = socket.handshake.auth.token;
  if (typeof authToken === "string") {
    return authToken;
  }

  const header = socket.handshake.headers.authorization;
  if (typeof header === "string" && header.startsWith("Bearer ")) {
    return header.slice("Bearer ".length);
  }

  const queryToken = socket.handshake.query.token;
  if (typeof queryToken === "string") {
    return queryToken;
  }

  if (Array.isArray(queryToken) && typeof queryToken[0] === "string") {
    return queryToken[0];
  }

  return "";
}

export function initWs(server: HttpServer) {
  const io = new Server(server, {
    path: "/ws",
  });

  io.use((socket, next) => {
    if (!RUNNER_TOKEN) {
      next();
      return;
    }

    if (getToken(socket) === RUNNER_TOKEN) {
      next();
      return;
    }

    next(new Error("Unauthorized"));
  });

  io.on("connection", (socket) => {
    console.log("Client connected");
    socket.emit("ok");

    socket.on("ping", (payload: { id?: string } = {}, ack?: Ack) => {
      reply(ack, { type: "pong", id: payload.id });
    });

    socket.on(
      "write",
      async (payload: { id?: string; path?: string; content?: string } = {}, ack?: Ack) => {
        try {
          if (!payload.path || typeof payload.content !== "string") {
            reply(ack, {
              type: "error",
              id: payload.id,
              error: "path and content are required",
            });
            return;
          }

          await writeWorkspaceFile(payload.path, payload.content);
          reply(ack, { type: "ok", id: payload.id, path: payload.path });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Request failed";
          reply(ack, { type: "error", id: payload.id, error: message });
        }
      }
    );

    socket.on("delete", async (payload: { id?: string; path?: string } = {}, ack?: Ack) => {
      try {
        if (!payload.path) {
          reply(ack, { type: "error", id: payload.id, error: "path is required" });
          return;
        }

        await deleteWorkspacePath(payload.path);
        reply(ack, { type: "ok", id: payload.id, path: payload.path });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Request failed";
        reply(ack, { type: "error", id: payload.id, error: message });
      }
    });

    socket.on("read", async (payload: { id?: string; path?: string } = {}, ack?: Ack) => {
      try {
        if (!payload.path) {
          reply(ack, { type: "error", id: payload.id, error: "path is required" });
          return;
        }

        const content = await readWorkspaceFile(payload.path);
        reply(ack, { type: "file", id: payload.id, path: payload.path, content });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Request failed";
        reply(ack, { type: "error", id: payload.id, error: message });
      }
    });

    socket.on("list", async (payload: { id?: string; path?: string } = {}, ack?: Ack) => {
      try {
        const relative = payload.path || ".";
        const entries = await listWorkspacePath(relative);
        reply(ack, { type: "files", id: payload.id, path: relative, entries });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Request failed";
        reply(ack, { type: "error", id: payload.id, error: message });
      }
    });

    socket.on("disconnect", () => {
      console.log("Client disconnected");
    });
  });

  return io;
}
