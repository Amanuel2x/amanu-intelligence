export type Route = { name: string; saved: number; paid: number }
export type Savings = {
  saved: number
  pctOfSubagents: number
  pctOfTotal: number
  replies: number
  days: number
  routes: Route[]
  jobs?: number
  searches?: number
  /** [time, cost so far, cost so far had it all run on the main model] */
  points?: [number, number, number][]
  /** When this project first used the plugin. */
  started?: number
  lookups?: Lookups
  /** What this plugin's own agents saved, a part of `saved`. */
  ours?: number
}
/** A job or a search from an earlier session, read from the local logs. */
export type Past = { at: number; name: string; detail: string }
export type Hit = { path: string; line: number; kind: string; heading: string; snippet: string }
export type Tab = 'live' | 'savings' | 'recall' | 'usage' | 'about'
/** What scripts/audit.py counts over your prompt history. No prompt text. */
export type Audit = {
  prompts: number
  by_day: Record<string, number>
  median_len: number
  model_effort_switches: number
  make_sure: number
  still_again: number
  skills_installed: number
  skills_used_60d: number
  claude_md_kb: { path: string; kb: number }[]
  subagent_model: string | null
}
export type Usage = { status: 'idle' | 'busy' | 'done' | 'failed'; audit: Audit | null }
/** One thing Claude did: handed work to an agent, asked recall, loaded a skill, or ran a tool. */
export type Act = {
  id: string
  kind: 'agent' | 'recall' | 'skill' | 'grep' | 'tool' | 'guard' | 'check'
  name: string
  detail: string
  model: string
  count: number
  /** Tokens it read that never entered the main chat, less the report it sent back. */
  kept: number
  /** Hits from recall, or lines from a grep. */
  found: number | null
  /** The first places recall pointed to. */
  spots: string[]
  /** Calls still running, by id. An agent uses `seconds` instead. */
  calls: string[]
  /** What an agent is doing right now. */
  now: string
  at: number
  seconds: number | null
}
/** Code files changed this session, those no test run has covered since, and how the last run went. */
export type Work = { changed: string[]; untested: string[]; tests: '' | 'passed' | 'failed' }
/** What the stronger model said about the change, or null when it has not looked. */
export type Checking = { verdict: 'validated' | 'rejected' | 'inconclusive'; right: number | null; problem: string; by: string } | null
/** Checks in this project so far, and what they cost at list price. */
export type Checks = { n: number; rejected: number; unsure: number; fixed: number; usd: number }
export type Scope = '' | 'code' | 'note' | 'session'
/** A section picked in the pane, by its `path:line`, with the text Claude will get. */
/** Calls of one kind, and the tokens they returned in all. */
export type Lookup = { n: number; tokens: number }
export type Lookups = { recall: Lookup; grep: Lookup; read: Lookup }
export type Packed = { spot: string; text: string }
export type Search = { text: string; status: 'idle' | 'busy' | 'done' | 'failed'; hits: Hit[] }

declare module 'claude-code' {
  interface PluginState {
    'amanu-intelligence': {
      savings: Shaped<Savings | null>
      search: Shaped<Search>
      /** What is in the search field, and whether its suggestions are showing. */
      typed: Shaped<{ text: string; isOpen: boolean }>
      scope: Scope
      /** The person's own searches in this project, newest first. */
      recents: string[]
      tab: Tab
      acts: Shaped<Act[]>
      tally: Shaped<Record<string, number>>
      openAct: string
      usage: Shaped<Usage>
      /** Sections waiting to go out with the next prompt. */
      packed: Shaped<Packed[]>
      /** This session in dollars at list price, after every reply. `would` is subagent work priced at the main model. */
      live: Shaped<{ cost: number; paid: number; would: number; replies: number }>
      past: Shaped<{ job: Past[]; search: Past[] }>
      only: '' | 'job' | 'search'
      context: Shaped<{ tokens: number; window: number }>
      goal: string
      work: Shaped<Work>
      checked: Shaped<Checking>
      checks: Shaped<Checks>
      /** The last next step that was taken or skipped, so it is not offered again. */
      skipped: string
      isWorking: boolean
      isHidden: boolean
      isServing: boolean
    }
  }
}
