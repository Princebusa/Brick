import { useParams } from "react-router-dom"
import { recentChats } from "@/data/chats"
import { PromptBox } from "@/components/PromptBox"

export function ProjectChatPage() {
  const { projectId } = useParams()
  const chat = recentChats.find((item) => item.id === projectId)

  return (
    <div className="flex flex-1 flex-col">
      <div className="border-b px-4 py-3">
        <h1 className="font-heading text-lg font-semibold">
          {chat?.title || "Project"}
        </h1>
      </div>

      <div className="flex flex-1 items-end justify-center px-4 py-6">
        <PromptBox
          placeholder="Ask Brick to edit this project..."
          onSubmit={(prompt) => {
            console.log(projectId, prompt)
          }}
        />
      </div>
    </div>
  )
}
