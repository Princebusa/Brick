import { useState, type FormEvent, type KeyboardEvent } from "react"
import { ArrowUp } from "lucide-react"
import { cn } from "@/lib/utils"

type ChatComposerProps = {
  placeholder?: string
  disabled?: boolean
  onSubmit?: (value: string) => void | Promise<void>
}

export function ChatComposer({
  placeholder = "Ask Brick...",
  disabled = false,
  onSubmit,
}: ChatComposerProps) {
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
    } catch {
      // The parent surfaces the error; keep the draft so the user can retry.
    } finally {
      setSubmitting(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      void handleSubmit()
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-zinc-700/80 bg-[#1c1c1c] p-3 shadow-[0_0_0_1px_rgba(255,255,255,0.02)]"
    >
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={2}
        disabled={disabled || submitting}
        className="min-h-[52px] w-full resize-none bg-transparent text-sm leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-500 disabled:opacity-50"
      />

      <div className="mt-2 flex items-center justify-end">
        <button
          type="submit"
          disabled={!canSubmit}
          aria-label="Send message"
          className={cn(
            "flex size-8 items-center justify-center rounded-full transition-colors",
            canSubmit
              ? "bg-zinc-100 text-zinc-900 hover:bg-white"
              : "bg-zinc-800 text-zinc-500"
          )}
        >
          <ArrowUp className="size-4" />
        </button>
      </div>
    </form>
  )
}
