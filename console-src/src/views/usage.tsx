import { useEffect, useState } from "react"
import { CircleCheck, FileWarning, Layers, PackageX, Repeat } from "lucide-react"
import { Ticker } from "@/components/fx"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { api, type Audit } from "@/lib/api"
import { cn } from "@/lib/utils"

function Tile({ label, value, decimals, unit, note, className, big }: { label: string; value: number; decimals?: number; unit?: string; note?: React.ReactNode; className?: string; big?: boolean }) {
  return (
    <Card className={cn("justify-between gap-4 rounded-none border-0 p-5 shadow-none", className)}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <div>
        <p className={cn("font-mono leading-none font-semibold tracking-tight", big ? "text-5xl text-cyan sm:text-6xl" : "text-3xl")}>
          <Ticker value={value} decimals={decimals} />
          {unit && <span className="ml-1 text-base font-normal text-muted-foreground">{unit}</span>}
        </p>
        {note && <div className="mt-2 text-xs leading-5 text-muted-foreground">{note}</div>}
      </div>
    </Card>
  )
}

export function Usage({ active }: { active: boolean }) {
  const [data, setData] = useState<Audit>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const [wanted, setWanted] = useState(active)
  if (active && !wanted) setWanted(true)

  useEffect(() => {
    if (!wanted) return
    setError(undefined)
    api<Audit>("/api/audit").then(setData, (e: Error) => setError(e.message))
  }, [wanted, attempt])

  const prompts = data?.prompts ?? 0
  const share = (n = 0) => (prompts ? (100 * n) / prompts : 0)
  const installed = data?.skills_installed ?? 0
  const used = data?.skills_used_60d ?? 0
  const usedShare = installed ? (100 * used) / installed : 0

  const tips: { icon: typeof Repeat; color: string; text: string }[] = []
  if (data) {
    if (share(data.model_effort_switches) > 2) tips.push({ icon: Repeat, color: "text-amber", text: "Pick the model once per session. Switching throws away the prompt cache." })
    if (!data.subagent_model) tips.push({ icon: Layers, color: "text-violet", text: "Set CLAUDE_CODE_SUBAGENT_MODEL=sonnet so subagents stop inheriting the top model." })
    if (used < 0.1 * installed) tips.push({ icon: PackageX, color: "text-cyan", text: "Disable plugins you never use." })
    for (const m of data.claude_md_kb ?? []) if (m.kb > 8) tips.push({ icon: FileWarning, color: "text-amber", text: `Trim ${m.path} (${m.kb.toFixed(1)} KB) toward 200 lines.` })
  }

  return (
    <div>
      <h1 className="title">How you've been prompting</h1>
      <p role="status" className="mt-2 text-muted-foreground">
        {error ? "" : data ? "Counts only, read from this machine. No prompt text leaves the audit." : "Reading your local history…"}
      </p>

      {error && (
        <div role="alert" className="mt-6 rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <p className="font-semibold">Usage is not available.</p>
          <p className="mt-1 font-mono text-xs break-words text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setAttempt(attempt + 1)}>Try again</Button>
        </div>
      )}

      {!data && !error && (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-32" />)}
        </div>
      )}

      {data && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-3">
            <Tile big className="col-span-2 md:row-span-2" label="Prompts analysed" value={prompts} />
            <Tile label="Median prompt length" value={data.median_len ?? 0} unit="chars" />
            <Tile label="Model or effort switches" value={data.model_effort_switches ?? 0} note={`${share(data.model_effort_switches).toFixed(1)}% of prompts`} />
            <Tile label={'Prompts saying "make sure"'} value={share(data.make_sure)} decimals={1} unit="%" />
            <Tile label={'"still" and "again"'} value={share(data.still_again)} decimals={1} unit="%" />
            <Tile
              className="col-span-2 md:col-span-1"
              label="Skills used in 60 days"
              value={used}
              unit={`of ${installed.toLocaleString("en-US")}`}
              note={
                <div role="img" aria-label={`${usedShare.toFixed(0)}% of installed skills used`} className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full min-w-1 rounded-full bg-violet" style={{ width: `${Math.min(usedShare, 100)}%` }} />
                </div>
              }
            />
          </div>

          <Separator className="my-9" />
          <h2 className="sub">What to change</h2>
          {tips.length ? (
            <ul className="mt-4 space-y-4">
              {tips.map(({ icon: Icon, color, text }) => (
                <li key={text} className="flex gap-3">
                  <Icon className={cn("mt-1 size-5 shrink-0", color)} aria-hidden="true" />
                  <span className="max-w-[62ch] leading-7 break-words [overflow-wrap:anywhere]">{text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 flex gap-3">
              <CircleCheck className="size-5 shrink-0 text-cyan" aria-hidden="true" />
              Nothing to change. Your setup is lean.
            </p>
          )}
        </>
      )}
    </div>
  )
}
