// Adapted from dashboardcn (MIT, (c) dashboardcn contributors), item "activity-heatmap". https://dashboardcn.com
// Changes: fluid cells, native titles instead of 84 focusable buttons, one spoken summary,
// days past the newest record outlined.

import { heatmapCells } from "./heatmap-cells"
import { cn } from "@/lib/utils"

const DAY_NAMES = ["", "Mon", "", "Wed", "", "Fri", ""]

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })

export function ActivityHeatmap({ data, through, days = 84, unit = "prompts" }: { data: Record<string, number>; through?: string | null; days?: number; unit?: string }) {
  const cells = heatmapCells(new Date(), days)
  const values = cells.map((c) => Number(data[c.key]) || 0)
  const max = Math.max(0, ...values)
  const active = values.filter(Boolean).length
  // sqrt spreads out small values, so one huge day does not flatten the rest.
  const level = (v: number) => (v <= 0 || !max ? 0 : Math.max(1, Math.ceil(Math.sqrt(v / max) * 4)))
  const fill = ["var(--surface-2)", ...[30, 50, 72, 100].map((p) => `color-mix(in srgb, var(--accent) ${p}%, var(--surface-2))`)]
  const columns = cells[days - 1].column + 1
  // Days after the newest record are unknown, not quiet: draw them as empty outlines.
  const unknown = (key: string) => !!through && key > through

  return (
    <div className="font-mono text-2xs text-muted-foreground">
      <div role="img" aria-label={`${unit} per day over the last ${days} days${through ? `, recorded through ${through}` : ""}. Active on ${active} days, busiest day ${max}.`} className="flex gap-2">
        <div aria-hidden="true" className="grid grid-rows-7 gap-[3px]">
          {DAY_NAMES.map((d, i) => <span key={i} className="flex items-center leading-none">{d}</span>)}
        </div>
        <div aria-hidden="true" className="grid min-w-0 flex-1 grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, maxWidth: columns * 26 }}>
          {cells.map((c, i) => (
            <span
              key={c.key}
              title={unknown(c.key) ? `No record for ${fmt.format(c.date)}` : `${values[i]} ${unit} on ${fmt.format(c.date)}`}
              className={cn("aspect-square", unknown(c.key) && "border border-dashed border-line-strong")}
              style={{ gridColumn: c.column + 1, gridRow: c.row + 1, background: unknown(c.key) ? undefined : fill[level(values[i])] }}
            />
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span>{fmt.format(cells[0].date)} to {fmt.format(cells[days - 1].date)}</span>
        <span className="flex items-center gap-1">
          Less {fill.map((c) => <span key={c} className="size-2.5" style={{ background: c }} />)} More
        </span>
      </div>
    </div>
  )
}
