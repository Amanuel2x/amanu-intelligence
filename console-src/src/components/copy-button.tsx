import { useEffect, useState } from "react"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/afterglow/button"
import { copyText } from "@/lib/api"

export function CopyButton({ text, label = "Copy", ...props }: { text: string; label?: string } & React.ComponentProps<typeof Button>) {
  const [done, setDone] = useState<string>()
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(undefined), 1400)
    return () => clearTimeout(t)
  }, [done])
  return (
    <Button variant="outline" size="sm" {...props} onClick={async () => setDone((await copyText(text)) ? "Copied" : "Copy failed")}>
      {done === "Copied" ? <Check /> : <Copy />}
      <span aria-live="polite">{done ?? label}</span>
    </Button>
  )
}
