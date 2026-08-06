import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { PromptBox } from "@/components/PromptBox"
import { useProjects } from "@/projects/ProjectsContext"

export function DashboardPage() {
  const navigate = useNavigate()
  const { addProject } = useProjects()
  const [error, setError] = useState("")
  const [creating, setCreating] = useState(false)

  async function handleSubmit(prompt: string) {
    setError("")
    setCreating(true)

    try {
      const project = await addProject({ prompt })
      navigate(`/dashboard/${project.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project")
      throw err
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <h1 className="mb-6 font-heading text-3xl font-semibold tracking-tight">
        What should we build?
      </h1>
      <PromptBox onSubmit={handleSubmit} disabled={creating} />
      {creating ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Creating project and asking agent...
        </p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </div>
  )
}
