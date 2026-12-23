export function truncate(text: string, limit: number) {
  if (text.length <= limit) {
    return text;
  }

  const head = Math.floor(limit * 0.7);
  const tail = limit - head;
  const omitted = text.length - limit;

  return (
    text.slice(0, head) +
    `\n\n… [${omitted} characters truncated] …\n\n` +
    text.slice(text.length - tail)
  );
}

export function messageText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }

  if (!Array.isArray(content)) {
    return "";
  }

  let text = "";
  for (const part of content) {
    if (typeof part === "string") {
      text += part;
    } else if (typeof part === "object" && part !== null && "text" in part) {
      text += String((part as { text: unknown }).text);
    }
  }
  return text;
}

export function withLineNumbers(
  content: string,
  startLine = 1,
  endLine?: number
) {
  const lines = content.split("\n");
  const from = Math.max(1, startLine);
  const to = Math.min(lines.length, endLine ?? lines.length);

  if (from > lines.length) {
    return `(file has ${lines.length} lines; requested start ${from})`;
  }

  const width = String(to).length;
  const out: string[] = [];

  for (let i = from; i <= to; i++) {
    out.push(`${String(i).padStart(width, " ")}| ${lines[i - 1]}`);
  }

  return out.join("\n");
}

export type EditResult =
  | { ok: true; content: string; replacements: number }
  | { ok: false; error: string };

export function applyEdit(
  original: string,
  oldText: string,
  newText: string,
  replaceAll = false
): EditResult {
  if (oldText.length === 0) {
    return { ok: false, error: "old_text must not be empty" };
  }

  if (oldText === newText) {
    return { ok: false, error: "old_text and new_text are identical" };
  }

  const count = original.split(oldText).length - 1;

  if (count === 0) {
    const normalized = original.replace(/\r\n/g, "\n");
    if (normalized !== original && normalized.includes(oldText)) {
      return applyEdit(normalized, oldText, newText, replaceAll);
    }
    return {
      ok: false,
      error:
        "old_text was not found in the file. Re-read the file and copy the exact text, including whitespace.",
    };
  }

  if (count > 1 && !replaceAll) {
    return {
      ok: false,
      error: `old_text matches ${count} times. Include more surrounding context to make it unique, or set replace_all to true.`,
    };
  }

  const content = replaceAll
    ? original.split(oldText).join(newText)
    : original.replace(oldText, () => newText);

  return { ok: true, content, replacements: replaceAll ? count : 1 };
}

export type HistoryItem = {
  role: "user" | "assistant";
  content: string;
  /** Tool actions from that reply (e.g. "Wrote src/App.tsx"), if persisted. */
  actions?: string[];
};

export function compactHistory(
  items: HistoryItem[],
  maxMessages: number,
  maxCharsPerMessage = 4_000
): HistoryItem[] {
  const recent = items.slice(-maxMessages);

  while (recent.length > 0 && recent[0]?.role !== "user") {
    recent.shift();
  }

  return recent.map((item) => {
    let content = truncate(item.content, maxCharsPerMessage);

    if (item.role === "assistant" && item.actions && item.actions.length > 0) {
      const actions = truncate(item.actions.slice(0, 30).join("; "), 600);
      content += `\n\n[Actions taken in that reply: ${actions}]`;
    }

    return { role: item.role, content };
  });
}

export function shellQuote(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
