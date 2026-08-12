import { useEffect, useState } from "react"
import {
  joinSandboxPath,
  listProjectFiles,
  readProjectFile,
  type SandboxFileEntry,
} from "@/lib/sandboxFiles"

export function useSandboxFiles(
  projectId: string | undefined,
  hasSandbox: boolean
) {
  const [rootEntries, setRootEntries] = useState<SandboxFileEntry[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [fileContent, setFileContent] = useState("")
  const [loadingTree, setLoadingTree] = useState(false)
  const [loadingFile, setLoadingFile] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    async function loadRoot() {
      if (!projectId || !hasSandbox) {
        setRootEntries([])
        setSelectedPath(null)
        setFileContent("")
        setError("")
        return
      }

      setLoadingTree(true)
      setError("")

      try {
        const entries = await listProjectFiles(projectId, ".")
        setRootEntries(entries)
      } catch (err) {
        setRootEntries([])
        setError(err instanceof Error ? err.message : "Failed to list files")
      } finally {
        setLoadingTree(false)
      }
    }

    loadRoot()
  }, [projectId, hasSandbox])

  async function loadChildren(path: string) {
    if (!projectId) {
      throw new Error("Project not loaded")
    }

    return listProjectFiles(projectId, path)
  }

  async function openFile(path: string) {
    if (!projectId) {
      return
    }

    setSelectedPath(path)
    setLoadingFile(true)
    setError("")

    try {
      const content = await readProjectFile(projectId, path)
      setFileContent(content)
    } catch (err) {
      setFileContent("")
      setError(err instanceof Error ? err.message : "Failed to read file")
    } finally {
      setLoadingFile(false)
    }
  }

  async function refreshTree() {
    if (!projectId || !hasSandbox) {
      return
    }

    setLoadingTree(true)
    setError("")

    try {
      const entries = await listProjectFiles(projectId, ".")
      setRootEntries(entries)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to list files")
    } finally {
      setLoadingTree(false)
    }
  }

  return {
    rootEntries,
    selectedPath,
    fileContent,
    loadingTree,
    loadingFile,
    error,
    loadChildren,
    openFile,
    refreshTree,
    joinPath: joinSandboxPath,
  }
}
