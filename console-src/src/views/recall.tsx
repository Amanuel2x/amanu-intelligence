import * as m from "motion/react-m"
import { useEffect, useRef, useState } from "react"
import { Check, Copy, TriangleAlert } from "lucide-react"
import { Badge } from "@/components/afterglow/badge"
import { Button } from "@/components/afterglow/button"
import { Kbd } from "@/components/afterglow/kbd"
import { Led } from "@/components/afterglow/led"
import { Skeleton } from "@/components/afterglow/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/afterglow/tooltip"
import { TickBar } from "@/components/dashboardcn/tick-bar"
import { api, copyText, KINDS, KIND_COLOR, toKind, type Hit, type Kind, type Stats } from "@/lib/api"
import { cn } from "@/lib/utils"

const EXAMPLES = ["daily cap claim", "skill routing", "prompt cache"]
const BADGE = { code: "steel", note: "amber", session: "default" } as const
const PORT_NAME: Record<Kind, string> = { code: "Code", note: "Notes", session: "Sessions" }
const LIMIT = 8 // results asked for, and ticks per source meter: one tick is one hit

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
    <dl className="flex flex-wrap gap-x-4 gap-y-1">
      {stats.files != null && <Stat label="files">{stats.files.toLocaleString("en-US")}</Stat>}
      {chunks.length > 0 && (
        <Tooltip>
          <TooltipTrigger render={<div tabIndex={0} className="underline decoration-line-strong decoration-dotted underline-offset-4" />}>
            <Stat label="chunks">{chunks.reduce((a, [, n]) => a + n, 0).toLocaleString("en-US")}</Stat>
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

/** Code keeps a line-number gutter; notes and sessions read as prose. */
function Snippet({ text, line, code }: { text: string; line: number; code: boolean }) {
  return (
    <pre tabIndex={-1} className={cn("max-h-32 overflow-auto border-t border-line bg-background py-2 text-xs leading-6 text-muted-foreground", !code && "px-3 font-sans text-sm break-words whitespace-pre-wrap [font-stretch:100%]")}>
      {code
        ? text.replace(/\n$/, "").split("\n").map((row, i) => (
            <span key={i} className="flex">
              <span aria-hidden="true" className="w-12 shrink-0 pr-3 text-right text-faint select-none">{line + i}</span>
              <span className="min-w-0 pr-3 break-words whitespace-pre-wrap">{row}</span>
            </span>
          ))
        : text}
    </pre>
  )
}

function Result({ hit, onLink }: { hit: Hit; onLink: (link: string) => void }) {
  const kind = toKind(hit.kind)
  const where = `${hit.path}:${hit.line}`
  const [copied, setCopied] = useState<string>()
  const copy = async () => {
    setCopied((await copyText(where)) ? "Copied" : "Copy failed")
    setTimeout(() => setCopied(undefined), 1400)
  }
  return (
    <article
      tabIndex={0}
      data-result
      aria-label={`${kind} result, ${where}`}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) copy()
      }}
      className="group/hit border border-l-2 border-line border-l-(--k) bg-surface focus-visible:border-(--k) focus-visible:bg-surface-2"
      style={{ "--k": KIND_COLOR[kind] } as React.CSSProperties}
    >
      <div className="flex items-start gap-3 px-3 py-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
          <Tooltip>
            <TooltipTrigger render={<button type="button" onClick={copy} className="flex min-w-0 items-center gap-2 py-0.5 text-left font-mono text-xs text-(--k) hover:underline" />}>
              {/* allow a wrap after each slash before breaking inside a name */}
              <span className="min-w-0 [overflow-wrap:anywhere]">{where.split("/").flatMap((part, i) => (i ? ["/", <wbr key={i} />, part] : [part]))}</span>
              {copied === "Copied" ? <Check className="size-3.5 shrink-0" /> : <Copy className="size-3.5 shrink-0 opacity-55" />}
            </TooltipTrigger>
            <TooltipContent>Copy path</TooltipContent>
          </Tooltip>
          <span aria-live="polite" className={cn("font-mono text-2xs", copied === "Copy failed" ? "text-danger" : "text-foreground")}>{copied}</span>
        </div>
        <Badge variant={BADGE[kind]} className="mt-0.5">
          <span aria-hidden="true" className={cn("size-1.5 border border-current", kind !== "session" && "bg-current")} />
          {kind}
        </Badge>
      </div>
      {hit.heading && hit.heading !== hit.path && <h3 className="px-3 pb-2 text-base leading-snug font-semibold break-words">{hit.heading}</h3>}
      {hit.snippet && <Snippet text={hit.snippet} line={hit.line} code={kind === "code"} />}
      {!!hit.links?.length && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2 font-mono text-2xs text-muted-foreground">
          <span>Linked files</span>
          {hit.links.map((link, i) => (
            <Button key={i} variant="outline" size="sm" className="h-auto min-h-6 py-0.5 font-medium whitespace-normal break-all" onClick={() => onLink(String(link))}>
              {String(link)}
            </Button>
          ))}
        </div>
      )}
    </article>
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
      const hits = await api<Hit[]>(`/api/recall?k=${LIMIT}&q=` + encodeURIComponent(term))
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

      {/* One instrument: the prompt on top, a channel per source underneath. */}
      <div className="mt-6 border border-line-strong bg-surface has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-accent">
        <div className="relative flex items-center bg-background">
          <span aria-hidden="true" className="pointer-events-none absolute left-4 font-mono text-lg font-bold text-accent">❯</span>
          <input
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
            className="h-16 w-full min-w-0 bg-transparent pr-16 pl-11 font-mono text-base text-foreground caret-accent outline-none placeholder:text-muted-foreground focus-visible:outline-none sm:text-xl [&::-webkit-search-cancel-button]:hidden"
          />
          <Kbd className="absolute right-4">{q ? "esc" : "/"}</Kbd>
        </div>
        <div className="grid grid-cols-3 border-t border-line" role="group" aria-label="Filter results by source">
          {KINDS.map((k, i) => {
            const on = only === k
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                disabled={!counts[i]}
                onClick={() => setOnly(on ? undefined : k)}
                style={{ "--k": KIND_COLOR[k] } as React.CSSProperties}
                className={cn("flex min-w-0 flex-col gap-2 border-b-2 border-l border-line border-b-transparent px-2.5 py-2.5 text-left font-mono first:border-l-0 focus-visible:-outline-offset-2 sm:px-4", counts[i] > 0 && "hover:bg-surface-2", on && "border-b-(--k) bg-surface-2")}
              >
                <span className="flex w-full items-center gap-2 text-2xs sm:text-xs">
                  <Led hollow={k === "session"} className={cn(!counts[i] && !loading && "opacity-45", loading && "animate-led")} />
                  <span className="truncate text-foreground">{PORT_NAME[k]}</span>
                  {phase !== "idle" && <span className="ml-auto font-bold text-(--k)">{counts[i]}</span>}
                </span>
                <TickBar value={counts[i]} max={LIMIT} segments={LIMIT} color="var(--k)" busy={loading} />
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 font-mono text-2xs text-muted-foreground">
        <IndexStats />
        <p role="status" aria-live="polite" className="text-foreground">{status}</p>
      </div>

      {error && (
        <div role="alert" className="mt-6 flex gap-3 border border-danger bg-surface p-4">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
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
          <p className="mt-6 font-mono text-xs text-muted-foreground">Try</p>
          <ul className="mt-2 max-w-md border-y border-line">
            {EXAMPLES.map((x) => (
              <li key={x} className="border-b border-line last:border-b-0">
                <button type="button" onClick={() => run(x)} className="group flex w-full items-center gap-3 px-1 py-2.5 text-left font-mono text-sm hover:bg-surface-2">
                  <span aria-hidden="true" className="text-accent">❯</span>
                  {x}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading && !hits.length && (
        <div className="mt-4 space-y-2" aria-hidden="true">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      )}

      <div ref={list} className={cn("mt-4 space-y-2 transition-opacity", loading && "opacity-60")}>
        {shown.map((hit, i) => (
          <m.div key={`${state.q}-${hit.path}:${hit.line}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03, duration: 0.2 }}>
            <Result hit={hit} onLink={run} />
          </m.div>
        ))}
      </div>
      {shown.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-2xs text-muted-foreground max-sm:hidden">
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> move between results</span>
          <span><Kbd>Enter</Kbd> copies the path</span>
          <span><Kbd>Esc</Kbd> clears</span>
        </p>
      )}
    </div>
  )
}
