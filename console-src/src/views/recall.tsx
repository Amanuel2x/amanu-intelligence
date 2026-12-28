import * as m from "motion/react-m"
import { useEffect, useRef, useState } from "react"
import { Check, Copy, FileCode2, History, Link2, NotebookPen, Search, TriangleAlert } from "lucide-react"
import { Wires } from "@/components/wires"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { api, copyText, KINDS, KIND_COLOR, toKind, type Hit, type Kind, type Stats } from "@/lib/api"
import { cn } from "@/lib/utils"

const EXAMPLES = ["daily cap claim", "skill routing", "prompt cache"]
const ICONS = { code: FileCode2, note: NotebookPen, session: History }
const PORT_NAME: Record<Kind, string> = { code: "Code", note: "Notes", session: "Sessions" }

function ago(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000
  if (Number.isNaN(s)) return iso
  if (s < 90) return "just now"
  if (s < 5400) return `${Math.round(s / 60)} min ago`
  if (s < 129600) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86400)} days ago`
}

function IndexStats() {
  const [stats, setStats] = useState<Stats | null>()
  useEffect(() => {
    api<Stats>("/api/stats").then(setStats, () => setStats(null))
  }, [])
  if (stats === undefined) return <Skeleton className="h-4 w-72 max-w-full" />
  if (stats === null) return <p>Index stats are not available.</p>
  const chunks = Object.entries(stats.chunks ?? {})
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1">
      {stats.files != null && <Stat label="files">{stats.files.toLocaleString("en-US")}</Stat>}
      {chunks.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <div tabIndex={0} className="rounded-sm underline decoration-border decoration-dotted underline-offset-4">
              <Stat label="chunks">{chunks.reduce((a, [, n]) => a + n, 0).toLocaleString("en-US")}</Stat>
            </div>
          </TooltipTrigger>
          <TooltipContent>{chunks.map(([k, n]) => `${n} ${k}`).join(", ")}</TooltipContent>
        </Tooltip>
      )}
      {stats.links != null && <Stat label="links">{stats.links.toLocaleString("en-US")}</Stat>}
      {stats.db_bytes != null && <Stat label="KB on disk">{Math.round(stats.db_bytes / 1024).toLocaleString("en-US")}</Stat>}
      {stats.last_indexed && (
        <div className="flex gap-1.5">
          <dt>indexed</dt>
          <dd className="text-foreground">{ago(stats.last_indexed)}</dd>
        </div>
      )}
    </dl>
  )
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-row-reverse justify-end gap-1.5">
      <dt>{label}</dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  )
}

function Result({ hit, onLink }: { hit: Hit; onLink: (link: string) => void }) {
  const kind = toKind(hit.kind)
  const Icon = ICONS[kind]
  const where = `${hit.path}:${hit.line}`
  const [copied, setCopied] = useState<string>()
  const copy = async () => {
    setCopied((await copyText(where)) ? "Copied" : "Copy failed")
    setTimeout(() => setCopied(undefined), 1400)
  }
  return (
    <Card
      role="article"
      tabIndex={0}
      data-result
     
      aria-label={`${kind} result, ${where}`}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) copy()
      }}
      className="relative gap-2 overflow-hidden rounded-lg py-4 pr-4 pl-5 shadow-none transition-colors hover:border-(--k)/50 focus-visible:border-(--k) sm:pl-6"
      style={{ "--k": KIND_COLOR[kind] } as React.CSSProperties}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-(--k)" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Badge variant="outline" className="border-(--k)/50 bg-(--k)/10 text-(--k)">
          <Icon aria-hidden="true" />
          {kind}
        </Badge>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" onClick={copy} className="group flex min-w-0 items-center gap-1.5 rounded-sm text-left font-mono text-xs break-all text-muted-foreground hover:text-foreground">
              {where}
              {copied === "Copied" ? <Check className="size-3.5 shrink-0 text-cyan" /> : <Copy className="size-3.5 shrink-0 opacity-50 group-hover:opacity-100" />}
            </button>
          </TooltipTrigger>
          <TooltipContent>Copy path</TooltipContent>
        </Tooltip>
        <span aria-live="polite" className={cn("text-xs", copied === "Copy failed" ? "text-destructive" : "text-cyan")}>{copied}</span>
      </div>
      {hit.heading && hit.heading !== hit.path && <h3 className="text-base leading-snug font-semibold break-words">{hit.heading}</h3>}
      {hit.snippet && (
        <pre tabIndex={-1} className={cn("max-h-28 overflow-auto break-words whitespace-pre-wrap text-muted-foreground", kind === "code" ? "font-mono text-xs leading-6" : "font-sans text-sm leading-6 [font-stretch:100%]")}>
          {hit.snippet}
        </pre>
      )}
      {!!hit.links?.length && (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Link2 className="size-3.5" aria-hidden="true" />
          <span className="sr-only">Linked files</span>
          {hit.links.map((link, i) => (
            <Button key={i} variant="outline" size="xs" className="h-auto min-h-6 rounded-full py-0.5 font-mono whitespace-normal break-all" onClick={() => onLink(String(link))}>
              {String(link)}
            </Button>
          ))}
        </div>
      )}
    </Card>
  )
}

type State = { phase: "idle" | "loading" | "done"; hits: Hit[]; error?: string; q: string }

export function Recall({ inputRef }: { inputRef: React.RefObject<HTMLInputElement | null> }) {
  const [q, setQ] = useState("")
  const [state, setState] = useState<State>({ phase: "idle", hits: [], q: "" })
  const [only, setOnly] = useState<Kind>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef(0)
  const list = useRef<HTMLDivElement>(null)

  async function search(raw: string) {
    clearTimeout(timer.current)
    const term = raw.trim()
    const mine = ++latest.current
    setOnly(undefined)
    if (!term) return setState({ phase: "idle", hits: [], q: "" })
    setState((s) => ({ ...s, phase: "loading", error: undefined }))
    try {
      const hits = await api<Hit[]>("/api/recall?k=8&q=" + encodeURIComponent(term))
      if (mine === latest.current) setState({ phase: "done", hits, q: term })
    } catch (e) {
      if (mine === latest.current) setState({ phase: "done", hits: [], error: (e as Error).message, q: term })
    }
  }

  function type(value: string) {
    setQ(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => search(value), 200)
  }

  function run(value: string) {
    const v = value.slice(0, 200)
    setQ(v)
    search(v)
    inputRef.current?.focus()
  }

  /* ↑/↓ walk real focus through the results, Esc clears, Enter copies the top hit. */
  function onKeyDown(e: React.KeyboardEvent) {
    const cards = [...(list.current?.querySelectorAll<HTMLElement>("[data-result]") ?? [])]
    const at = cards.indexOf(document.activeElement as HTMLElement)
    if (e.key === "Escape") {
      e.preventDefault()
      run("")
    } else if (e.key === "ArrowDown" && cards.length) {
      e.preventDefault()
      cards[Math.min(at + 1, cards.length - 1)].focus()
    } else if (e.key === "ArrowUp" && at >= 0) {
      e.preventDefault()
      if (at === 0) inputRef.current?.focus()
      else cards[at - 1].focus()
    } else if (e.key === "Enter" && e.target === inputRef.current && cards.length) {
      cards[0].focus()
      cards[0].querySelector("button")?.click() // the path button: copies and says so
    }
  }

  const { phase, hits, error } = state
  const loading = phase === "loading"
  const counts = KINDS.map((k) => hits.filter((h) => toKind(h.kind) === k).length)
  const shown = only ? hits.filter((h) => toKind(h.kind) === only) : hits
  const count = hits.length === 1 ? "1 hit" : `${hits.length} hits`
  const status = loading ? "Searching…" : error ? "" : phase === "done" ? (hits.length ? `${count}${only ? `, showing ${shown.length} from ${PORT_NAME[only].toLowerCase()}` : ""}` : "No matches. Try fewer words.") : ""

  return (
    <div onKeyDown={onKeyDown}>
      <h1 className="title">Find it without re-reading it.</h1>
      <div className="beam mt-7">
        <div className="relative flex items-center rounded-[12.5px] bg-card">
          <Search className="pointer-events-none absolute left-4 size-5 text-muted-foreground" aria-hidden="true" />
          <Input
            ref={inputRef}
            id="q"
            type="search"
            aria-label="Search notes, sessions and code"
            aria-keyshortcuts="/"
            placeholder="Notes, sessions, code"
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            value={q}
            onChange={(e) => type(e.target.value)}
            className="h-14 rounded-[12.5px] border-0 bg-transparent pr-12 pl-12 text-lg shadow-none focus-visible:ring-0 focus-visible:outline-none md:text-lg dark:bg-transparent [&::-webkit-search-cancel-button]:hidden"
          />
          <kbd className="pointer-events-none absolute right-4 rounded border px-2 py-0.5 text-xs text-muted-foreground">{q ? "esc" : "/"}</kbd>
        </div>
      </div>

      <Wires className="block h-10 w-full" live={counts.map((n) => !loading && n > 0)} busy={loading} />
      <div className="grid grid-cols-3 gap-2 sm:gap-3" role="group" aria-label="Filter results by source">
        {KINDS.map((k, i) => {
          const Icon = ICONS[k]
          const on = only === k
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              disabled={!counts[i]}
              onClick={() => setOnly(on ? undefined : k)}
              style={{ "--k": KIND_COLOR[k] } as React.CSSProperties}
              className={cn(
                "flex min-w-0 items-center justify-center gap-2 rounded-full border bg-card px-2 py-2 text-sm text-muted-foreground transition-colors",
                counts[i] > 0 && "border-(--k)/60 text-foreground hover:bg-(--k)/10",
                on && "border-(--k) bg-(--k)/20",
              )}
            >
              <Icon className="size-4 shrink-0 text-(--k) max-sm:hidden" aria-hidden="true" />
              <span className="truncate">{PORT_NAME[k]}</span>
              {phase !== "idle" && <span className="font-mono text-xs text-(--k)">{counts[i]}</span>}
            </button>
          )
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-xs text-muted-foreground">
        <IndexStats />
        <p role="status" aria-live="polite" className="text-foreground">{status}</p>
      </div>

      {error && (
        <div role="alert" className="mt-6 flex gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold">The index is not available.</p>
            <p className="mt-1 font-mono text-xs leading-5 break-words text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => search(q)}>Try again</Button>
          </div>
        </div>
      )}

      {phase === "idle" && (
        <div className="mt-10">
          <p className="max-w-[52ch] text-base leading-7 text-muted-foreground">
            Recall searches this project's notes, past sessions and code, so you find things without re-reading files.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-muted-foreground">Try</span>
            {EXAMPLES.map((x) => (
              <Button key={x} variant="outline" size="sm" className="rounded-full font-mono text-xs" onClick={() => run(x)}>{x}</Button>
            ))}
          </div>
        </div>
      )}

      {loading && !hits.length && (
        <div className="mt-4 space-y-3" aria-hidden="true">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      )}

      <div ref={list} className={cn("mt-4 space-y-3 transition-opacity", loading && "opacity-60")}>
        {shown.map((hit, i) => (
          <m.div key={`${state.q}-${hit.path}:${hit.line}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03, duration: 0.2 }}>
            <Result hit={hit} onLink={run} />
          </m.div>
        ))}
      </div>
      {shown.length > 0 && (
        <p className="mt-4 text-xs text-muted-foreground max-sm:hidden">
          <kbd>↑</kbd> <kbd>↓</kbd> move between results, <kbd>Enter</kbd> copies the path, <kbd>Esc</kbd> clears.
        </p>
      )}
    </div>
  )
}
