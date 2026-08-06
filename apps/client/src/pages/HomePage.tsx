import { useState } from "react"
import { useNavigate } from "react-router-dom"
import hero from "@/assets/hero.png"
import { PromptBox } from "@/components/PromptBox"
import { useAuth } from "@/auth/AuthContext"
import { createProject } from "@/lib/projects"

export function HomePage() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState("")
  const [creating, setCreating] = useState(false)

  async function handleSubmit(prompt: string) {
    setError("")

    if (!user) {
      navigate("/signin", { state: { from: "/dashboard" } })
      return
    }

    setCreating(true)

    try {
      const project = await createProject({ prompt })
      navigate(`/dashboard/${project.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project")
      throw err
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="relative mx-auto flex h-[100vh] w-full flex-col items-center px-4 py-24 text-center">
      <div className="absolute inset-0 top-0 left-0 h-full w-full">
        <img
          className="h-full w-full object-cover object-bottom"
          src={hero}
          alt="Hero"
        />
      </div>

      <div className="relative z-10 flex h-full w-full flex-col items-center justify-end pb-16">
        <h1 className="mb-6 font-heading text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Ready to build?
        </h1>

        <PromptBox
          onSubmit={handleSubmit}
          disabled={loading || creating}
        />

        {creating ? (
          <p className="mt-3 text-sm text-white/80">
            Creating project and asking agent...
          </p>
        ) : null}
        {error ? <p className="mt-3 text-sm text-red-200">{error}</p> : null}
      </div>
    </div>
  )
}
