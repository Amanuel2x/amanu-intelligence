// Adapted from dashboardcn (MIT, (c) dashboardcn contributors), item "tick-bar". https://dashboardcn.com
// Changes: square ticks only, decorative (the number beside it carries the value), optional scanning state.
import { cn } from "@/lib/utils"

export function TickBar({ value, max = 100, segments = 40, color, busy, className }: { value: number; max?: number; segments?: number; color: string; busy?: boolean; className?: string }) {
  const fraction = Math.min(1, Math.max(0, value / (max || 1)))
  // Any non-zero value lights at least one tick so small values still register.
  const filled = fraction === 0 ? 0 : Math.max(1, Math.round(fraction * segments))
  return (
    <div aria-hidden="true" className={cn("flex h-3 w-full gap-[2px]", className)}>
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className={cn("h-full min-w-0 flex-1 bg-surface-2 transition-colors", busy && "animate-led")}
          style={{ backgroundColor: i < filled ? color : undefined, transitionDelay: `${i * 25}ms`, animationDelay: busy ? `${i * 90}ms` : undefined }}
        />
      ))}
    </div>
  )
}
