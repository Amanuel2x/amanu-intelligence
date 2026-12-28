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
    return false
  }
}
