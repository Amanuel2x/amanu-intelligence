import { domAnimation, LazyMotion, MotionConfig } from "motion/react"
import { StrictMode, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { BarChart3, Boxes, Command as CommandIcon, Copy, ExternalLink, Heart, Search, TextSearch } from "lucide-react"
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command"
import { TooltipProvider } from "@/components/ui/tooltip"
import { copyText, REPO_URL } from "@/lib/api"
import { cn } from "@/lib/utils"
import { About } from "@/views/about"
import { Recall } from "@/views/recall"
import { Stack } from "@/views/stack"
import { Usage } from "@/views/usage"
import "./index.css"

const VIEWS = [
  { id: "recall", name: "Recall", icon: TextSearch },
  { id: "usage", name: "Usage", icon: BarChart3 },
  { id: "stack", name: "Stack", icon: Boxes },
  { id: "about", name: "About", icon: Heart },
]

const subscribe = (cb: () => void) => {
  addEventListener("hashchange", cb)
  return () => removeEventListener("hashchange", cb)
}
const currentView = () => (VIEWS.some((v) => "#" + v.id === location.hash) ? location.hash.slice(1) : "recall")

function App() {
  const view = useSyncExternalStore(subscribe, currentView)
  const [palette, setPalette] = useState(false)
  const [toast, setToast] = useState("")
  const search = useRef<HTMLInputElement>(null)

  function focusSearch() {
    location.hash = "recall"
    // Focus at once so the next keystroke lands; if the view is still hidden, retry after it paints.
    search.current?.focus()
    if (document.activeElement !== search.current) requestAnimationFrame(() => requestAnimationFrame(() => search.current?.focus()))
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPalette((o) => !o)
      } else if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as HTMLElement).matches("input, textarea")) {
        e.preventDefault()
        focusSearch()
      }
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(""), 1800)
    return () => clearTimeout(t)
  }, [toast])

  const pick = (fn: () => void) => () => {
    setPalette(false)
    fn()
  }
  const copy = (text: string) => async () => setToast((await copyText(text)) ? `Copied ${text}` : "Copy failed")

  return (
    <div className="min-h-dvh md:flex">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus() }} className="sr-only z-50 rounded bg-card p-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>

      <aside className="z-20 flex shrink-0 flex-col border-border bg-rail max-md:flex-row max-md:items-center max-md:justify-between max-md:border-b max-md:px-4 max-md:py-3 md:sticky md:top-0 md:h-dvh md:w-52 md:border-r md:p-4">
        <a href="#recall" className="rounded-md px-2 font-mono leading-tight md:mt-3">
          <span className="block text-lg font-bold tracking-tight">
            amanu<span aria-hidden="true" className="ml-1 inline-block h-[0.95em] w-[0.5em] translate-y-[0.1em] bg-cyan" />
          </span>
          <span className="block text-[0.65rem] text-muted-foreground">intelligence</span>
        </a>

        <nav aria-label="Views" className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:border-t max-md:bg-rail max-md:pb-[env(safe-area-inset-bottom)] md:mt-10">
          <ul className="flex md:flex-col md:gap-1">
            {VIEWS.map(({ id, name, icon: Icon }) => (
              <li key={id} className="max-md:flex-1">
                <a
                  href={"#" + id}
                  aria-current={view === id ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground max-md:flex-col max-md:gap-1 max-md:rounded-none max-md:py-2.5 max-md:text-xs max-md:focus-visible:-outline-offset-2",
                    view === id && "bg-accent text-foreground max-md:bg-transparent",
                  )}
                >
                  {view === id && <span aria-hidden="true" className="absolute bg-cyan max-md:inset-x-6 max-md:top-0 max-md:h-0.5 md:inset-y-2 md:left-0 md:w-0.5" />}
                  <Icon className={cn("size-4.5", view === id && "text-cyan")} aria-hidden="true" />
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <button type="button" onClick={() => setPalette(true)} aria-keyshortcuts="Meta+K Control+K" className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground md:mt-auto">
          <CommandIcon className="size-4" aria-hidden="true" />
          Commands
          <kbd className="ml-auto text-xs max-md:hidden">{/Mac|iP/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd>
        </button>
      </aside>

      <main id="main" tabIndex={-1} className="relative min-w-0 flex-1 outline-none">
        <div aria-hidden="true" className="board pointer-events-none absolute inset-x-0 top-0 h-80 opacity-60" />
        <div className="relative mx-auto w-full max-w-3xl px-4 pt-8 pb-28 sm:px-8 md:pt-14 md:pb-20">
          <section hidden={view !== "recall"} aria-label="Recall"><Recall inputRef={search} /></section>
          <section hidden={view !== "usage"} aria-label="Usage"><Usage active={view === "usage"} /></section>
          {view === "stack" && <section aria-label="Stack"><Stack /></section>}
          {view === "about" && <section aria-label="About"><About /></section>}
        </div>
      </main>

      <CommandDialog
        open={palette}
        onOpenChange={setPalette}
        title="Command palette"
        description="Jump to a view or run a command"
        showCloseButton={false}
        className="top-[18%] translate-y-0 border-border shadow-2xl shadow-black/60"
      >
        <CommandInput placeholder="Type a command" />
        <CommandList className="max-h-[min(420px,60dvh)]">
          <CommandEmpty>No command matches.</CommandEmpty>
          <CommandGroup heading="Go to">
            {VIEWS.map(({ id, name, icon: Icon }) => (
              <CommandItem key={id} onSelect={pick(() => { location.hash = id })}>
                <Icon />
                {name}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Actions">
            <CommandItem onSelect={pick(() => { setTimeout(focusSearch, 250) })}>
              <Search />
              Focus search
              <CommandShortcut>/</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={pick(copy("bash setup.sh"))}>
              <Copy />
              Copy install command (core)
            </CommandItem>
            <CommandItem onSelect={pick(copy("bash setup.sh --full"))}>
              <Copy />
              Copy install command (full)
            </CommandItem>
            <CommandItem onSelect={pick(() => window.open(REPO_URL, "_blank", "noopener,noreferrer"))}>
              <ExternalLink />
              Open the GitHub repo
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>

      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-6">
        {toast && <span className="rounded-full border border-cyan/50 bg-popover px-4 py-2 text-sm shadow-xl">{toast}</span>}
      </div>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LazyMotion features={domAnimation} strict>
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={300}>
        <App />
      </TooltipProvider>
    </MotionConfig>
    </LazyMotion>
  </StrictMode>,
)
