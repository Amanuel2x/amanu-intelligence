export const REPO_URL = "https://github.com/Amanuel2x/amanu-intelligence"

export type Kind = "code" | "note" | "session"
export const KINDS: Kind[] = ["code", "note", "session"]
export const KIND_COLOR: Record<Kind, string> = { code: "var(--accent-2)", note: "var(--accent)", session: "var(--text)" }
export const toKind = (k: unknown): Kind => (k === "note" || k === "session" ? k : "code")

export type Hit = { path: string; line: number; kind: string; heading?: string; snippet?: string; links?: string[] }
export type Stats = { files?: number; chunks?: Record<string, number>; links?: number; db_bytes?: number; last_indexed?: string }
export type Audit = {
  prompts?: number
  by_day?: Record<string, number>
  history_through?: string | null
  median_len?: number
  model_effort_switches?: number
  make_sure?: number
  still_again?: number
  skills_installed?: number
  skills_used_60d?: number
  claude_md_kb?: { path: string; kb: number }[]
  subagent_model?: string | null
}

export async function api<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error("HTTP " + res.status)
  const data = await res.json()
  if (data && data.error) throw new Error(data.error)
  return data as T
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Some embedded browsers block the clipboard API, so copy through a hidden textarea.
    const box = document.createElement("textarea")
    box.value = text
    box.readOnly = true
    box.setAttribute("aria-label", "Copy this text by hand")
    box.className = "fixed top-0 left-0 opacity-0"
    const prev = document.activeElement as HTMLElement | null
    // Stay inside an open dialog, or its focus trap takes the selection away.
    ;(prev?.closest("[role=dialog]") ?? document.body).append(box)
    box.select()
    let ok = false
    try {
      ok = document.execCommand("copy")
    } catch {
      // ok stays false
    }
    if (ok) {
      box.remove()
      prev?.focus()
    } else {
      // Both ways failed: show the text, selected, until the reader moves on.
      box.className = "fixed inset-x-4 top-16 z-50 border border-accent bg-surface p-3 font-mono text-xs"
      document.body.append(box)
      setTimeout(() => {
        box.select()
        box.onblur = () => box.remove()
      }, 300) // after a closing dialog has handed focus back
    }
    return ok
  }
}
