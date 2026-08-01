import { Link } from "react-router-dom"
import { useProjects } from "@/projects/ProjectsContext"
import { getProjectTitle } from "@/lib/projects"

export function ProjectsPage() {
  const { projects, loading, error } = useProjects()

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        All projects
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Browse every project you have created.
      </p>

      {loading ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading projects...</p>
      ) : null}

      {error ? <p className="mt-6 text-sm text-destructive">{error}</p> : null}

      {!loading && !error && projects.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          No projects yet. Create one from the home page.
        </p>
      ) : null}

      {!loading && projects.length > 0 ? (
        <ul className="mt-6 divide-y rounded-lg border">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                to={`/dashboard/${project.id}`}
                className="block px-4 py-3 text-sm hover:bg-accent"
              >
                {getProjectTitle(project)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
