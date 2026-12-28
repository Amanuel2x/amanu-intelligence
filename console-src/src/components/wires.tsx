import { KINDS, KIND_COLOR } from "@/lib/api"

/** x (or y) of the three equal columns (or rows), in a 0..600 viewBox. */
const SLOTS = [100, 300, 500]

/** Three wires out of one hub, in the banner's colours. `down` fans to columns, `right` to rows. */
export function Wires({ live, busy, dir = "down", className }: { live: boolean[]; busy?: boolean; dir?: "down" | "right"; className?: string }) {
  const down = dir === "down"
  return (
    <svg className={className} viewBox={down ? "0 0 600 40" : "0 0 40 600"} preserveAspectRatio="none" aria-hidden="true">
      {SLOTS.map((s, i) => (
        <path
          key={s}
          className="wire"
          data-live={live[i]}
          data-busy={busy}
          style={{ "--wire": KIND_COLOR[KINDS[i]] } as React.CSSProperties}
          d={down ? `M300 0 C300 26 ${s} 10 ${s} 40` : `M0 300 C26 300 10 ${s} 40 ${s}`}
        />
      ))}
    </svg>
  )
}
