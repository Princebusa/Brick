import { useState, type FormEvent, type KeyboardEvent } from "react"
import { ArrowUp } from "lucide-react"
import { cn } from "@/lib/utils"

type PromptBoxProps = {
  placeholder?: string
  className?: string
  disabled?: boolean
  onSubmit?: (value: string) => void | Promise<void>
}

export function PromptBox({
  placeholder = "Ask Brick to build a web app",
  className,
  disabled = false,
  onSubmit,
}: PromptBoxProps) {
  const [value, setValue] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const canSubmit = value.trim().length > 0 && !disabled && !submitting

  async function handleSubmit(event?: FormEvent) {
    event?.preventDefault()

    const prompt = value.trim()
    if (!prompt || disabled || submitting) {
      return
    }

    setSubmitting(true)

    try {
      await onSubmit?.(prompt)
      setValue("")
    } finally {
      setSubmitting(false)
    }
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
        rows={2}
        disabled={disabled || submitting}
        className="min-h-[56px] w-full resize-none bg-transparent text-sm text-white outline-none placeholder:text-zinc-500 disabled:opacity-60 md:text-base"
      />

      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={!canSubmit}
          className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-gray-700 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Create chat"
        >
          <ArrowUp className="size-4" />
        </button>
      </div>
    </form>
  )
}
