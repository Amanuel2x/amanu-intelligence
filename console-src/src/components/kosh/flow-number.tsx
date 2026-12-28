// Adapted from Kosh UI (MIT, (c) Rishabh Shukla), item "flow-number". https://koshui.dev
// Changes: rolls upward once from zero on mount; trend flash, motion provider and settle callback removed.
import { useReducedMotion } from "motion/react"
import { useEffect, useState } from "react"
import "./flow-number.css"

const REEL = Array.from({ length: 10 }, (_, i) => i).join("\n")

export function FlowNumber({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const reduced = useReducedMotion()
  const [rolled, setRolled] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setRolled(true)))
    return () => cancelAnimationFrame(frame)
  }, [])
  const chars = [...value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })]
  return (
    <span className="k-flow">
      {/* Screen readers get the number as text, not stacked digits. */}
      <span className="sr-only">{chars.join("")}</span>
      <span aria-hidden="true" className="k-flow__row">
        {chars.map((char, i) =>
          /\d/.test(char) ? (
            <span key={chars.length - i} className="k-flow__slot">
              <span
                className="k-flow__reel"
                data-reel={REEL}
                // Stagger from the units digit leftwards: the eye follows the carry.
                style={{ transform: `translateY(${rolled || reduced ? -Number(char) * 10 : 0}%)`, transitionDelay: `${Math.min(chars.length - 1 - i, 6) * 40}ms` }}
              />
            </span>
          ) : (
            <span key={chars.length - i}>{char}</span>
          ),
        )}
      </span>
    </span>
  )
}
