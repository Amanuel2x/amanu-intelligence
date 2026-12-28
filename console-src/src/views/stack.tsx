import { CopyButton } from "@/components/fx"
import { Wires } from "@/components/wires"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

const TIERS = [
  { name: "scout", model: "Haiku", job: "find, read, summarize", color: "#5eead4" },
  { name: "builder", model: "Sonnet", job: "edits from a plan, tests", color: "#a78bfa" },
  { name: "main thread", model: "your model", job: "design, root cause, judgment", color: "#fbbf24" },
]

const PLUGINS = [
  ["amanu-intelligence", "core", "MIT", "this repo"],
  ["ponytail", "core", "MIT"],
  ["frontend-design", "core", "Apache-2.0"],
  ["ecc", "full", "MIT"],
  ["ruflo-core + ruflo-cost-tracker", "full", "MIT"],
  ["vercel", "full", "Apache-2.0"],
]

const INSTALL = [
  ["bash setup.sh", "Core plugins"],
  ["bash setup.sh --full", "Core and full plugins"],
]

export function Stack() {
  return (
    <div>
      <h1 className="title">One prompt, three places to send it</h1>
      <p className="mt-2 max-w-[60ch] text-muted-foreground">The skill-chooser turns your prompt into a task card and routes the work to the cheapest model that can do it.</p>

      <div className="mt-7 grid grid-cols-[auto_minmax(24px,1fr)_minmax(0,1.6fr)] items-stretch">
        <div className="self-center rounded-xl border border-violet bg-card px-3 py-3 sm:px-5">
          <p className="font-mono text-xs font-semibold sm:text-sm">skill-chooser</p>
          <p className="mt-1 text-xs text-muted-foreground max-sm:max-w-24">task card, size, route</p>
        </div>
        <div className="relative">
          <Wires dir="right" live={[true, true, true]} className="absolute inset-0 h-full w-full" />
        </div>
        <ul className="grid auto-rows-fr">
          {TIERS.map((t) => (
            <li key={t.name} className="flex items-center py-1.5">
              <div className="w-full rounded-lg border border-l-[3px] bg-card px-3 py-2.5 sm:px-4" style={{ borderLeftColor: t.color }}>
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-mono text-xs font-semibold sm:text-sm">{t.name}</span>
                  <span className="text-xs" style={{ color: t.color }}>{t.model}</span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{t.job}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <h2 className="sub mt-12">Plugins</h2>
      <div className="mt-3 overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="px-4">Plugin</TableHead>
              <TableHead>Profile</TableHead>
              <TableHead className="pr-4">License</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {PLUGINS.map(([name, profile, license, extra]) => (
              <TableRow key={name}>
                <TableCell className="px-4 py-3 whitespace-normal">
                  <span className="font-mono text-xs break-words">{name}</span>
                  {extra && <span className="ml-2 text-xs text-muted-foreground">{extra}</span>}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={cn(profile === "core" ? "border-cyan/50 text-cyan" : "border-violet/50 text-violet")}>{profile}</Badge>
                </TableCell>
                <TableCell className="pr-4 text-muted-foreground">{license}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <h2 className="sub mt-12">Install</h2>
      <ul className="mt-3 space-y-3">
        {INSTALL.map(([cmd, what]) => (
          <li key={cmd} className="rounded-xl border bg-rail p-3 pl-4">
            <p className="text-xs text-muted-foreground">{what}</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <code className="text-sm"><span aria-hidden="true" className="mr-2 text-cyan select-none">$</span>{cmd}</code>
              <CopyButton text={cmd} aria-label={`Copy ${cmd}`} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
