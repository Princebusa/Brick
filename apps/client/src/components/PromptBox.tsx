import { useState, type FormEvent, type KeyboardEvent } from "react"
import { ArrowUpIcon } from "lucide-react"
import { cn } from "@/lib/utils"

type PromptBoxProps = {
  placeholder?: string
  className?: string
  onSubmit?: (value: string) => void
}

export function PromptBox({
  placeholder = "Ask Brick to build a web app",
  className,
  onSubmit,
}: PromptBoxProps) {
  const [value, setValue] = useState("")

  function handleSubmit(event?: FormEvent) {
    event?.preventDefault()

    const prompt = value.trim()
    if (!prompt) {
      return
    }

    onSubmit?.(prompt)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      handleSubmit()
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "flex w-full max-w-3xl flex-col rounded-[28px] border border-white/10 bg-[#1a1a1a] p-4 text-left shadow-2xl",
        className
      )}
    >
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={3}
        className="min-h-[72px] w-full resize-none bg-transparent text-base text-white outline-none placeholder:text-zinc-500"
      />

      <div className="mt-3 flex  justify-end">
       

        <div className="flex items-center gap-1">


          <button
            type="button"
            className="flex bg-gray-700 cursor-pointer size-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Voice input"
          >
          <ArrowUpIcon className="size-4"  color="white"/>
          </button>
        </div>
      </div>
    </form>
  )
}
