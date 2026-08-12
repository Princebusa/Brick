import { useState } from "react"
import { ChevronDown, ChevronRight, File, Folder } from "lucide-react"
import { cn } from "@/lib/utils"
import type { SandboxFileEntry } from "@/lib/sandboxFiles"

type FileTreeProps = {
  entries: SandboxFileEntry[]
  selectedPath: string | null
  loadChildren: (path: string) => Promise<SandboxFileEntry[]>
  onOpenFile: (path: string) => void
  joinPath: (parent: string, name: string) => string
  parentPath?: string
  depth?: number
  variant?: "light" | "dark"
}

export function FileTree({
  entries,
  selectedPath,
  loadChildren,
  onOpenFile,
  joinPath,
  parentPath = ".",
  depth = 0,
  variant = "light",
}: FileTreeProps) {
  const isDark = variant === "dark"

  return (
    <ul className="select-none text-sm">
      {entries.map((entry) => {
        const path = joinPath(parentPath, entry.name)

        if (entry.type === "directory") {
          return (
            <DirectoryNode
              key={path}
              name={entry.name}
              path={path}
              depth={depth}
              selectedPath={selectedPath}
              loadChildren={loadChildren}
              onOpenFile={onOpenFile}
              joinPath={joinPath}
              variant={variant}
            />
          )
        }

        return (
          <li key={path}>
            <button
              type="button"
              onClick={() => onOpenFile(path)}
              className={cn(
                "flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 py-1 text-left transition-colors",
                isDark
                  ? "text-zinc-300 hover:bg-zinc-800"
                  : "hover:bg-muted",
                selectedPath === path &&
                  (isDark
                    ? "bg-zinc-800 font-medium text-white"
                    : "bg-muted font-medium")
              )}
              style={{ paddingLeft: `${depth * 12 + 8}px` }}
            >
              <File
                className={cn(
                  "size-3.5 shrink-0",
                  isDark ? "text-zinc-500" : "text-muted-foreground"
                )}
              />
              <span className="truncate">{entry.name}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function DirectoryNode({
  name,
  path,
  depth,
  selectedPath,
  loadChildren,
  onOpenFile,
  joinPath,
  variant,
}: {
  name: string
  path: string
  depth: number
  selectedPath: string | null
  loadChildren: (path: string) => Promise<SandboxFileEntry[]>
  onOpenFile: (path: string) => void
  joinPath: (parent: string, name: string) => string
  variant: "light" | "dark"
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [children, setChildren] = useState<SandboxFileEntry[] | null>(null)
  const [error, setError] = useState("")
  const isDark = variant === "dark"

  async function toggle() {
    if (open) {
      setOpen(false)
      return
    }

    setOpen(true)

    if (children) {
      return
    }

    setLoading(true)
    setError("")

    try {
      const next = await loadChildren(path)
      setChildren(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load folder")
    } finally {
      setLoading(false)
    }
  }

  return (
    <li>
      <button
        type="button"
        onClick={toggle}
        className={cn(
          "flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 py-1 text-left transition-colors",
          isDark
            ? "text-zinc-300 hover:bg-zinc-800"
            : "hover:bg-muted"
        )}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        {open ? (
          <ChevronDown
            className={cn(
              "size-3.5 shrink-0",
              isDark ? "text-zinc-500" : "text-muted-foreground"
            )}
          />
        ) : (
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0",
              isDark ? "text-zinc-500" : "text-muted-foreground"
            )}
          />
        )}
        <Folder
          className={cn(
            "size-3.5 shrink-0",
            isDark ? "text-zinc-500" : "text-muted-foreground"
          )}
        />
        <span className="truncate">{name}</span>
      </button>

      {open ? (
        <div>
          {loading ? (
            <p
              className={cn(
                "px-2 py-1 text-xs",
                isDark ? "text-zinc-500" : "text-muted-foreground"
              )}
              style={{ paddingLeft: `${(depth + 1) * 12 + 8}px` }}
            >
              Loading...
            </p>
          ) : null}
          {error ? (
            <p
              className="px-2 py-1 text-xs text-red-400"
              style={{ paddingLeft: `${(depth + 1) * 12 + 8}px` }}
            >
              {error}
            </p>
          ) : null}
          {children ? (
            <FileTree
              entries={children}
              selectedPath={selectedPath}
              loadChildren={loadChildren}
              onOpenFile={onOpenFile}
              joinPath={joinPath}
              parentPath={path}
              depth={depth + 1}
              variant={variant}
            />
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
