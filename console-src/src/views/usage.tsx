import { useEffect, useState } from "react"
import { Badge } from "@/components/afterglow/badge"
import { Button } from "@/components/afterglow/button"
import { Pane } from "@/components/afterglow/pane"
import { Skeleton } from "@/components/afterglow/skeleton"
import { ActivityHeatmap } from "@/components/dashboardcn/activity-heatmap"
import { TickBar } from "@/components/dashboardcn/tick-bar"
import { FlowNumber } from "@/components/kosh/flow-number"
import { api, type Audit } from "@/lib/api"
import { cn } from "@/lib/utils"

/** One gauge line: name, meter, reading. */
function Readout({ label, value, decimals, unit, meter }: { label: string; value: number; decimals?: number; unit?: string; meter?: { value: number; max: number; color: string; note?: string; label?: string } }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(9rem,auto)]">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="justify-self-end font-mono text-xl font-bold md:order-3 md:col-start-3">
        <FlowNumber value={value} decimals={decimals} />
        {unit && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{unit}</span>}
      </dd>
      {meter && (
        <dd className="col-span-2 md:col-span-1" {...(meter.label ? { role: "img", "aria-label": meter.label } : {})}>
          <TickBar value={meter.value} max={meter.max} segments={32} color={meter.color} />
          {meter.note && <p className="mt-1.5 font-mono text-2xs text-muted-foreground">{meter.note}</p>}
        </dd>
      )}
    </div>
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
  // Noon, so the ISO date is not read as UTC midnight and shown a day early.
  const newest = data?.history_through ? new Date(data.history_through + "T12:00") : undefined
  // Only worth saying when the newest prompt is old; a day or two of quiet is normal.
  const through = newest && new Date().setHours(12, 0, 0, 0) - newest.getTime() > 3 * 86_400_000 ? newest.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : undefined
  const share = (n = 0) => (prompts ? (100 * n) / prompts : 0)
  const installed = data?.skills_installed ?? 0
  const used = data?.skills_used_60d ?? 0
  const usedShare = installed ? (100 * used) / installed : 0

  const tips: { tone: "amber" | "steel" | "default"; tag: string; text: string }[] = []
  if (data) {
    if (share(data.model_effort_switches) > 2) tips.push({ tone: "default", tag: "cache", text: "Pick the model once per session. Switching throws away the prompt cache." })
    if (!data.subagent_model) tips.push({ tone: "amber", tag: "agents", text: "Set CLAUDE_CODE_SUBAGENT_MODEL=sonnet so subagents stop inheriting the top model." })
    if (used < 0.1 * installed) tips.push({ tone: "steel", tag: "plugins", text: "Disable plugins you never use." })
    for (const m of data.claude_md_kb ?? []) if (m.kb > 8) tips.push({ tone: "default", tag: "context", text: `Trim ${m.path} (${m.kb.toFixed(1)} KB) toward 200 lines.` })
  }

  return (
    <div>
      <h1 className="title">How you've been prompting</h1>
      <p role="status" className="mt-2 text-muted-foreground">
        {error ? "" : data ? "Counts only, read from this machine. No prompt text leaves the audit." : "Reading your local history…"}
      </p>

      {error && (
        <div role="alert" className="mt-6 border border-danger bg-surface p-4">
          <p className="font-semibold">Usage is not available.</p>
          <p className="mt-1 font-mono text-xs break-words text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setAttempt(attempt + 1)}>Try again</Button>
        </div>
      )}

      {!data && !error && (
        <div className="mt-6 space-y-3" aria-hidden="true">
          <Skeleton className="h-52" />
          <Skeleton className="h-72" />
        </div>
      )}

      {data && (
        <>
          <div className={cn("mt-6 grid gap-3", data.by_day && "md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]")}>
            <Pane title="Prompts analysed" meta={through && `history ends ${through}`} bodyClassName="flex items-center px-4 py-6">
              <p className="font-mono text-[clamp(3.25rem,9vw,5.5rem)] leading-none font-extrabold tracking-tighter text-foreground [font-stretch:75%]">
                <FlowNumber value={prompts} />
              </p>
            </Pane>
            {data.by_day && (
              <Pane title="Activity" meta={through ? `84 days, history ends ${through}` : "last 84 days"} bodyClassName="p-4">
                <ActivityHeatmap data={data.by_day} through={data.history_through} />
              </Pane>
            )}
          </div>

          <dl className="mt-3 border border-line bg-surface">
            <Readout label="Median prompt length" value={data.median_len ?? 0} unit="chars" />
            <Readout label="Model or effort switches" value={data.model_effort_switches ?? 0} meter={{ value: share(data.model_effort_switches), max: 100, color: "var(--color-foreground)", note: `${share(data.model_effort_switches).toFixed(1)}% of prompts` }} />
            <Readout label={'Prompts saying "make sure"'} value={share(data.make_sure)} decimals={1} unit="%" meter={{ value: share(data.make_sure), max: 100, color: "var(--color-accent)" }} />
            <Readout label={'"still" and "again"'} value={share(data.still_again)} decimals={1} unit="%" meter={{ value: share(data.still_again), max: 100, color: "var(--color-accent)" }} />
            <Readout label="Skills used in 60 days" value={used} unit={`of ${installed.toLocaleString("en-US")}`} meter={{ value: usedShare, max: 100, color: "var(--color-steel)", label: `${usedShare.toFixed(0)}% of installed skills used` }} />
          </dl>

          <Pane title="What to change" className="mt-8">
            {tips.length ? (
              <ul>
                {tips.map(({ tone, tag, text }) => (
                  <li key={text} className="flex flex-col gap-x-4 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 sm:flex-row sm:items-baseline">
                    <Badge variant={tone} className="sm:w-20">{tag}</Badge>
                    <span className="min-w-0 max-w-[68ch] leading-6 [overflow-wrap:anywhere]">{text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-baseline gap-4 px-4 py-4">
                <Badge>ok</Badge>
                Nothing to change. Your setup is lean.
              </p>
            )}
          </Pane>
        </>
      )}
    </div>
  )
}
