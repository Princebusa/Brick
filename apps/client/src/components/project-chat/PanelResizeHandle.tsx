import type { PointerEvent as ReactPointerEvent } from "react"
import { cn } from "@/lib/utils"

type PanelResizeHandleProps = {
  dragging: boolean
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
}

export function PanelResizeHandle({
  dragging,
  onPointerDown,
}: PanelResizeHandleProps) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize chat panel"
      onPointerDown={onPointerDown}
      className={cn(
        "group relative z-10 w-1 shrink-0 cursor-col-resize bg-transparent",
        "hover:bg-zinc-600/50",
        dragging && "bg-zinc-500/70"
      )}
    >
      <div className="absolute inset-y-0 -left-1 -right-1" />
    </div>
  )
}
