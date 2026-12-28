import { domAnimation, LazyMotion, MotionConfig } from "motion/react"
import { StrictMode, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { BarChart3, Boxes, Copy, ExternalLink, Heart, Search, TextSearch } from "lucide-react"
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/afterglow/command"
import { TooltipProvider } from "@/components/afterglow/tooltip"
import { Caret } from "@/components/afterglow/caret"
import { Kbd } from "@/components/afterglow/kbd"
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
    <div className="min-h-dvh">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus() }} className="sr-only z-50 bg-surface p-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>

      {/* tmux-style bar: name, numbered windows, command key. Windows move to the bottom on phones. */}
      <header className="sticky top-0 z-20 flex h-12 items-stretch border-b border-line bg-background font-mono">
        <a href="#recall" className="flex items-center gap-2 px-4 text-sm font-extrabold tracking-tight focus-visible:-outline-offset-2 md:border-r md:border-line">
          amanu<Caret className="h-4 w-2" />
          <span className="text-2xs font-normal text-muted-foreground max-lg:hidden">intelligence</span>
        </a>
        <nav aria-label="Views" className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:border-t max-md:border-line max-md:bg-background max-md:pb-[env(safe-area-inset-bottom)] md:flex">
          <ul className="flex">
            {VIEWS.map(({ id, name, icon: Icon }) => (
              <li key={id} className="flex max-md:flex-1">
                <a
                  href={"#" + id}
                  aria-current={view === id ? "page" : undefined}
                  className={cn(
                    "flex w-full items-center justify-center gap-2 border-line px-4 text-xs font-medium text-muted-foreground hover:bg-surface-2 hover:text-foreground focus-visible:-outline-offset-2 max-md:flex-col max-md:gap-1 max-md:py-2.5 max-md:text-2xs md:border-r",
                    view === id && "bg-accent text-accent-ink hover:bg-accent hover:text-accent-ink focus-visible:outline-accent-ink",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" onClick={() => setPalette(true)} aria-keyshortcuts="Meta+K Control+K" className="ml-auto flex items-center gap-2 border-l border-line px-4 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground focus-visible:-outline-offset-2">
          Commands
          <Kbd>{/Mac|iP/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</Kbd>
        </button>
      </header>

      <main id="main" tabIndex={-1} className="min-w-0 outline-none">
        <div className="mx-auto w-full max-w-4xl px-4 pt-8 pb-28 sm:px-8 md:pt-12 md:pb-20">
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
        className="top-[18%] translate-y-0"
      >
        <Command>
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
        </Command>
      </CommandDialog>

      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-6">
        {toast && <span className="border border-accent bg-surface px-4 py-2 font-mono text-xs">{toast}</span>}
      </div>
    </div>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LazyMotion features={domAnimation} strict>
    <MotionConfig reducedMotion="user">
      <TooltipProvider delay={300}>
        <App />
      </TooltipProvider>
    </MotionConfig>
    </LazyMotion>
  </StrictMode>,
)
