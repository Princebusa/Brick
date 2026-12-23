const BLOCKED: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(dev|start|preview)\b/,
    reason:
      "The dev server is already running on port 5173 and hot-reloads your changes. Do not start another one.",
  },
  {
    pattern: /(^|[\s;&|])(npx\s+)?vite(\s+(dev|serve|preview))?\s*($|[;&|])/,
    reason:
      "The dev server is already running on port 5173. Use `npm run build` to check for errors instead.",
  },
  {
    pattern: /\brm\s+(-[a-zA-Z]*\s+)*(\/|~|\/home\/user\/?)(\s|$)/,
    reason: "Refusing to delete the filesystem root or home directory.",
  },
  {
    pattern: /\b(pkill|killall)\b|\bkill\s+-9\s+1\b/,
    reason: "Killing processes can take down the dev server. Not allowed.",
  },
  {
    pattern: /\b(shutdown|reboot|halt)\b/,
    reason: "System power commands are not allowed.",
  },
  {
    pattern: /:\(\)\s*\{\s*:\|:&\s*\};:/,
    reason: "Fork bombs are not allowed.",
  },
];

export function checkCommand(command: string): { ok: true } | { ok: false; reason: string } {
  const trimmed = command.trim();

  if (!trimmed) {
    return { ok: false, reason: "Command is empty." };
  }

  for (const rule of BLOCKED) {
    if (rule.pattern.test(trimmed)) {
      return { ok: false, reason: rule.reason };
    }
  }

  return { ok: true };
}
