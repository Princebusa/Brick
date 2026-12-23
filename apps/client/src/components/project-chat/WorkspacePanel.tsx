import {
  Code2,
  ExternalLink,
  Eye,
  Globe,
  RefreshCw,
} from "lucide-react"
import { FileTree } from "@/components/workspace/FileTree"
import { cn } from "@/lib/utils"
import type { SandboxFileEntry } from "@/lib/sandboxFiles"

type WorkspaceTab = "preview" | "code"

type WorkspacePanelProps = {
  tab: WorkspaceTab
  onTabChange: (tab: WorkspaceTab) => void
  previewUrl: string | null
  sandboxId: string | null
  sandboxError?: string
  iframeKey: number
  onRefreshPreview: () => void
  files: {
    rootEntries: SandboxFileEntry[]
    selectedPath: string | null
    fileContent: string
    loadingTree: boolean
    loadingFile: boolean
    error: string
    loadChildren: (path: string) => Promise<SandboxFileEntry[]>
    openFile: (path: string) => void
    joinPath: (parent: string, name: string) => string
  }
}

export function WorkspacePanel({
  tab,
  onTabChange,
  previewUrl,
  sandboxId,
  sandboxError,
  iframeKey,
  onRefreshPreview,
  files,
}: WorkspacePanelProps) {
  const pendingMessage = sandboxError
    ? sandboxError
    : "Starting the sandbox… this can take a few seconds."
  return (
    <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex h-13 shrink-0 items-center gap-1  px-2">
        <div className="flex items-center gap-0.5 rounded-lg bg-zinc-900/80 p-0.5">
          <button
            type="button"
            onClick={() => onTabChange("preview")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              tab === "preview"
                ? "bg-zinc-800 text-white shadow-sm"
                : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
            )}
          >
            <Globe className="size-3.5" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => onTabChange("code")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              tab === "code"
                ? "bg-zinc-800 text-white shadow-sm"
                : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
            )}
          >
            <Code2 className="size-3.5" />
            Code
          </button>
        </div>

        <div className="ml-auto flex items-center gap-1">
          {tab === "preview" ? (
            <>
              <button
                type="button"
                onClick={onRefreshPreview}
                disabled={!previewUrl}
                aria-label="Refresh preview"
                className="inline-flex size-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
              >
                <RefreshCw className="size-3.5" />
              </button>
              {previewUrl ? (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open preview in new tab"
                  className="inline-flex size-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <ExternalLink className="size-3.5" />
                </a>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden rounded-[20px] border border-white/10 mb-2 mr-2">
        {tab === "preview" ? (
          previewUrl ? (
            <iframe
              key={iframeKey}
              title="Live preview"
              src={previewUrl}
              className="size-full border-0 bg-white"
              allow="accelerometer; camera; encrypted-media; geolocation; gyroscope; microphone; midi"
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-2 bg-[#111] px-6 text-center">
              <Eye className="size-8 text-zinc-600" />
              <p className="font-heading text-base font-medium text-zinc-200">
                Live preview
              </p>
              <p
                className={cn(
                  "max-w-sm text-sm",
                  sandboxError ? "text-red-400" : "text-zinc-500"
                )}
              >
                {pendingMessage}
              </p>
            </div>
          )
        ) : !sandboxId ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 bg-[#111] px-6 text-center">
            <Code2 className="size-8 text-zinc-600" />
            <p className="font-heading text-base font-medium text-zinc-200">
              Code
            </p>
            <p
              className={cn(
                "max-w-sm text-sm",
                sandboxError ? "text-red-400" : "text-zinc-500"
              )}
            >
              {pendingMessage}
            </p>
          </div>
        ) : (
          <div className="flex size-full min-h-0 bg-[#111]">
            <aside className="flex w-56 shrink-0 flex-col border-r border-white/10 bg-[#141414]">
              <div className="border-b border-white/10 px-3 py-2">
                <p className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
                  Files
                </p>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto py-1">
                {files.loadingTree ? (
                  <p className="px-3 py-2 text-xs text-zinc-500">
                    Loading files…
                  </p>
                ) : files.rootEntries.length > 0 ? (
                  <FileTree
                    entries={files.rootEntries}
                    selectedPath={files.selectedPath}
                    loadChildren={files.loadChildren}
                    onOpenFile={files.openFile}
                    joinPath={files.joinPath}
                    variant="dark"
                  />
                ) : (
                  <p className="px-3 py-2 text-xs text-zinc-500">
                    {files.error || "No files yet"}
                  </p>
                )}
              </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
              <div className="shrink-0 border-b border-white/10 px-3 py-2">
                <p className="truncate font-mono text-xs text-zinc-500">
                  {files.selectedPath || "Select a file"}
                </p>
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                {files.loadingFile ? (
                  <p className="p-4 text-sm text-zinc-500">Loading file…</p>
                ) : files.selectedPath ? (
                  <pre className="p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-zinc-300">
                    {files.fileContent}
                  </pre>
                ) : (
                  <div className="flex size-full items-center justify-center px-6 text-center">
                    <p className="text-sm text-zinc-500">
                      Pick a file from the tree to view it.
                    </p>
                  </div>
                )}
              </div>
              {files.error ? (
                <p className="shrink-0 border-t border-white/10 px-3 py-2 text-xs text-red-400">
                  {files.error}
                </p>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
