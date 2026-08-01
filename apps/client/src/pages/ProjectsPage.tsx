import { Link } from "react-router-dom"
import { recentChats } from "@/data/chats"

export function ProjectsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        All projects
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Browse every project you have created.
      </p>

      <ul className="mt-6 divide-y rounded-lg border">
        {recentChats.map((chat) => (
          <li key={chat.id}>
            <Link
              to={`/dashboard/${chat.id}`}
              className="block px-4 py-3 text-sm hover:bg-accent"
            >
              {chat.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
