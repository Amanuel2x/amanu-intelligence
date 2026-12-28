// Adapted from Afterglow (MIT, (c) Daniel Schmidt), item "terminal-window". https://afterglow.thebuilder.dk
// Changes: the "terminal" variant only, without window controls or resizing.
import type * as React from "react"
import { cn } from "@/lib/utils"

export function Pane({ title, meta, className, bodyClassName, children, ...props }: Omit<React.ComponentProps<"section">, "title"> & { title: string; meta?: React.ReactNode; bodyClassName?: string }) {
  return (
    <section data-slot="terminal-window" className={cn("flex min-w-0 flex-col border border-line bg-surface", className)} {...props}>
      <header className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line bg-surface-2 px-3 py-1.5 font-mono text-2xs">
        <h2 className="font-semibold text-foreground">{title}</h2>
        {meta != null && <div className="text-muted-foreground">{meta}</div>}
      </header>
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  )
}
