import { Badge } from "@/components/afterglow/badge"
import { Connector } from "@/components/afterglow/connector"
import { Led } from "@/components/afterglow/led"
import { Pane } from "@/components/afterglow/pane"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/afterglow/table"
import { CopyButton } from "@/components/copy-button"
import { cn } from "@/lib/utils"

/* An example of the card the skill-chooser writes before it routes. */
const CARD = [
  ["Goal", "Enter on a Recall result copies its path:line"],
  ["Done when", "the clipboard holds path:line after pressing Enter"],
  ["Scope", "console-src/ / not the server"],
  ["Size", "S"],
  ["Assume", "the clipboard API works on 127.0.0.1"],
]

const TIERS = [
  { name: "scout", model: "Haiku", job: "find, read, summarize", color: "var(--accent-2)" },
  { name: "builder", model: "Sonnet", job: "edits from a plan, tests", color: "var(--accent)" },
  { name: "main thread", model: "your model", job: "design, root cause, judgment", color: "var(--text)", hollow: true },
]

const PLUGINS = [
  ["amanu-intelligence", "core", "MIT", "this repo"],
  ["bundled skills · 18", "core", "MIT", "inside amanu-intelligence"],
  ["frontend-design", "core", "Apache-2.0"],
  ["ecc", "optional", "MIT"],
  ["ponytail", "optional", "MIT"],
  ["ruflo-core + ruflo-cost-tracker", "optional", "MIT"],
  ["vercel", "optional", "Apache-2.0"],
]

const INSTALL = [
  ["bash setup.sh", "Core"],
  ["bash setup.sh --full", "Core and optional extras"],
]

export function Stack() {
  return (
    <div>
      <h1 className="title">One prompt, three places to send it</h1>
      <p className="mt-2 max-w-[60ch] text-muted-foreground">The skill-chooser turns your prompt into a task card and routes the work to the cheapest model that can do it.</p>

      {/* card -> bus -> three routes; stacks vertically on narrow screens */}
      <div className="mt-6 flex flex-col lg:flex-row lg:items-stretch">
        <Pane title="skill-chooser" meta="task card, size, route" className="lg:flex-[1.15]" bodyClassName="px-4 py-3">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 font-mono text-xs leading-5">
            {CARD.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-steel">{k}:</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </Pane>

        <div aria-hidden="true" className="relative h-6 w-full max-lg:w-px max-lg:bg-line-strong lg:flex lg:h-auto lg:w-10 lg:items-center">
          <Connector className="max-lg:hidden" />
        </div>

        <ul className="relative flex flex-col gap-2 lg:flex-1 lg:justify-between">
          {TIERS.map((t) => (
            <li key={t.name} className="relative flex-1 pl-6" style={{ "--k": t.color } as React.CSSProperties}>
              {/* the bus: a trunk with one elbow per route */}
              <span aria-hidden="true" className="absolute -top-2 bottom-0 left-0 w-px bg-line-strong [li:first-child>&]:top-0 [li:last-child>&]:bottom-1/2 lg:[li:first-child>&]:top-1/2" />
              <span aria-hidden="true" className="absolute top-1/2 left-0 h-px w-6 bg-(--k)" />
              <div className="flex h-full flex-col justify-center border border-l-2 border-line border-l-(--k) bg-surface px-3 py-2.5">
                <p className="flex flex-wrap items-center gap-x-2 font-mono text-sm">
                  <Led hollow={t.hollow} />
                  <span className="font-bold">{t.name}</span>
                  <span className="ml-auto text-xs text-(--k)">{t.model}</span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{t.job}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <Pane title="Plugins" meta={`${PLUGINS.length} entries`} className="mt-10">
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
                <TableCell className="px-4 py-2.5 whitespace-normal">
                  <span className="break-words text-foreground">{name}</span>
                  {extra && <span className="ml-2 text-2xs text-muted-foreground">{extra}</span>}
                </TableCell>
                <TableCell>
                  <Badge variant={profile === "core" ? "steel" : "amber"}>{profile}</Badge>
                </TableCell>
                <TableCell className={cn("pr-4 text-muted-foreground")}>{license}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Pane>

      <Pane title="Install" className="mt-10">
        <ul>
          {INSTALL.map(([cmd, what]) => (
            <li key={cmd} className="border-b border-line bg-background px-4 py-3 last:border-b-0">
              <p className="font-mono text-2xs text-muted-foreground"># {what}</p>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <code className="text-sm"><span aria-hidden="true" className="mr-2 text-accent select-none">$</span>{cmd}</code>
                <CopyButton text={cmd} aria-label={`Copy ${cmd}`} />
              </div>
            </li>
          ))}
        </ul>
      </Pane>
    </div>
  )
}
