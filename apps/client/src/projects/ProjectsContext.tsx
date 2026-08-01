import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import {
  createProject,
  listProjects,
  type Project,
  type ProjectWithMessages,
} from "@/lib/projects"

type ProjectsContextValue = {
  projects: Project[]
  loading: boolean
  error: string
  refreshProjects: () => Promise<void>
  addProject: (input: {
    prompt: string
    name?: string
  }) => Promise<ProjectWithMessages>
}

const ProjectsContext = createContext<ProjectsContextValue | null>(null)

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const refreshProjects = useCallback(async () => {
    try {
      setError("")
      const list = await listProjects()
      setProjects(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load projects")
    }
  }, [])

  useEffect(() => {
    async function load() {
      try {
        await refreshProjects()
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [refreshProjects])

  async function addProject(input: { prompt: string; name?: string }) {
    const project = await createProject(input)
    setProjects((current) => [project, ...current])
    return project
  }

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        loading,
        error,
        refreshProjects,
        addProject,
      }}
    >
      {children}
    </ProjectsContext.Provider>
  )
}

export function useProjects() {
  const context = useContext(ProjectsContext)

  if (!context) {
    throw new Error("useProjects must be used inside ProjectsProvider")
  }

  return context
}
