import { useState } from "react"
import { Link } from "react-router-dom"
import { Search } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useProjects } from "@/projects/ProjectsContext"
import { getProjectTitle } from "@/lib/projects"

type SearchChatsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SearchChatsDialog({
  open,
  onOpenChange,
}: SearchChatsDialogProps) {
  const { projects, loading } = useProjects()
  const [query, setQuery] = useState("")

  const filteredProjects = projects.filter((project) => {
    const title = getProjectTitle(project).toLowerCase()
    return title.includes(query.toLowerCase())
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen)
        if (!nextOpen) {
          setQuery("")
        }
      }}
    >
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-4 py-3">
          <DialogTitle className="sr-only">Search chats</DialogTitle>
          <DialogDescription className="sr-only">
            Search your old chats and projects
          </DialogDescription>
          <div className="flex items-center gap-2">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search chats..."
              className="border-0 shadow-none focus-visible:ring-0"
              autoFocus
            />
          </div>
        </DialogHeader>

        <ScrollArea className="max-h-80">
          <div className="p-2">
            {loading ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                Loading...
              </p>
            ) : filteredProjects.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                No chats found
              </p>
            ) : (
              filteredProjects.map((project) => (
                <Link
                  key={project.id}
                  to={`/dashboard/${project.id}`}
                  onClick={() => onOpenChange(false)}
                  className="flex items-center rounded-md px-3 py-2 text-sm hover:bg-accent"
                >
                  {getProjectTitle(project)}
                </Link>
              ))
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
