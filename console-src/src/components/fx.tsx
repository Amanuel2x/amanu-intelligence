import { animate, useReducedMotion } from "motion/react"
import { useEffect, useState } from "react"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { copyText } from "@/lib/api"

/** Magic UI style number ticker. */
export function Ticker({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const reduced = useReducedMotion()
  const [n, setN] = useState(0)
  useEffect(() => {
    if (reduced) return setN(value)
    const run = animate(0, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1], onUpdate: setN })
    return () => run.stop()
  }, [value, reduced])
  return <>{n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>
}

export function CopyButton({ text, label = "Copy", ...props }: { text: string; label?: string } & React.ComponentProps<typeof Button>) {
  const [done, setDone] = useState<string>()
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(undefined), 1400)
    return () => clearTimeout(t)
  }, [done])
  return (
    <Button variant="outline" size="sm" {...props} onClick={async () => setDone((await copyText(text)) ? "Copied" : "Copy failed")}>
      {done === "Copied" ? <Check className="text-cyan" /> : <Copy />}
      <span aria-live="polite">{done ?? label}</span>
    </Button>
  )
}
