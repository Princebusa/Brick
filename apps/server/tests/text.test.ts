import { describe, expect, test } from "bun:test";
import {
  applyEdit,
  compactHistory,
  messageText,
  shellQuote,
  truncate,
  withLineNumbers,
} from "../harness/text";
import { checkCommand } from "../harness/commandPolicy";
import { resolveWorkspacePath, WORKSPACE } from "../orchestrator/sandboxFs";

describe("truncate", () => {
  test("keeps short text", () => {
    expect(truncate("hello", 10)).toBe("hello");
  });

  test("keeps head and tail with a notice", () => {
    const text = "a".repeat(50) + "b".repeat(50);
    const out = truncate(text, 20);
    expect(out.startsWith("a".repeat(14))).toBe(true);
    expect(out.endsWith("b".repeat(6))).toBe(true);
    expect(out).toContain("80 characters truncated");
  });
});

describe("applyEdit", () => {
  test("replaces a unique match", () => {
    const result = applyEdit("const a = 1;\nconst b = 2;", "const b = 2;", "const b = 3;");
    expect(result).toEqual({ ok: true, content: "const a = 1;\nconst b = 3;", replacements: 1 });
  });

  test("rejects ambiguous matches unless replaceAll", () => {
    const result = applyEdit("x x x", "x", "y");
    expect(result.ok).toBe(false);
    expect(applyEdit("x x x", "x", "y", true)).toEqual({ ok: true, content: "y y y", replacements: 3 });
  });

  test("reports missing text", () => {
    expect(applyEdit("abc", "zzz", "y").ok).toBe(false);
  });

  test("handles CRLF files", () => {
    const result = applyEdit("a\r\nb\r\n", "a\nb", "c");
    expect(result.ok).toBe(true);
  });

  test("does not interpret $ patterns in replacement", () => {
    const result = applyEdit("price", "price", "$& $1");
    expect(result).toEqual({ ok: true, content: "$& $1", replacements: 1 });
  });
});

describe("withLineNumbers", () => {
  test("numbers a range", () => {
    expect(withLineNumbers("a\nb\nc", 2, 3)).toBe("2| b\n3| c");
  });
});

describe("compactHistory", () => {
  test("keeps the most recent messages and starts with a user turn", () => {
    const items = Array.from({ length: 6 }, (_, i) => ({
      role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `m${i}`,
    }));
    const out = compactHistory(items, 3);
    expect(out.map((item) => item.content)).toEqual(["m4", "m5"]);
  });

  test("appends persisted tool actions to assistant history", () => {
    const out = compactHistory(
      [
        { role: "user", content: "create todo app" },
        {
          role: "assistant",
          content: "I built the Todo app.",
          actions: ["Wrote src/components/TodoApp.tsx", "Edited src/App.tsx"],
        },
      ],
      20
    );

    expect(out[1]?.content).toContain("I built the Todo app.");
    expect(out[1]?.content).toContain(
      "[Actions taken in that reply: Wrote src/components/TodoApp.tsx; Edited src/App.tsx]"
    );
  });
});

describe("messageText", () => {
  test("flattens content parts", () => {
    expect(messageText([{ type: "text", text: "a" }, "b"])).toBe("ab");
    expect(messageText("x")).toBe("x");
    expect(messageText(undefined)).toBe("");
  });
});

describe("shellQuote", () => {
  test("escapes single quotes", () => {
    expect(shellQuote("it's")).toBe(`'it'\\''s'`);
  });
});

describe("resolveWorkspacePath", () => {
  test("resolves relative paths inside the workspace", () => {
    expect(resolveWorkspacePath("src/App.tsx")).toBe(`${WORKSPACE}/src/App.tsx`);
    expect(resolveWorkspacePath("/src/App.tsx")).toBe(`${WORKSPACE}/src/App.tsx`);
    expect(resolveWorkspacePath(".")).toBe(WORKSPACE);
  });

  test("never escapes the workspace", () => {
    expect(resolveWorkspacePath("../../etc/passwd")).toBe(`${WORKSPACE}/etc/passwd`);
    expect(resolveWorkspacePath("src/../../..")).toBe(WORKSPACE);
  });
});

describe("checkCommand", () => {
  test("allows normal commands", () => {
    expect(checkCommand("npm install zustand").ok).toBe(true);
    expect(checkCommand("npm run build").ok).toBe(true);
    expect(checkCommand("npx vite build").ok).toBe(true);
  });

  test("blocks dev server and destructive commands", () => {
    expect(checkCommand("npm run dev").ok).toBe(false);
    expect(checkCommand("vite").ok).toBe(false);
    expect(checkCommand("rm -rf /").ok).toBe(false);
    expect(checkCommand("pkill node").ok).toBe(false);
    expect(checkCommand("   ").ok).toBe(false);
  });
});
