// The bar above the prompt and the pane beside the chat. Versions of Claude Code
// without function hooks skip this file, and the rest of the plugin works the same.
import { atom, read, update } from 'claude-code'
import type { Elements, ElementTable, EngineInterface, Register } from 'claude-code'

import type { Audit, Usage as Habits, Act, Checking, Hit, Lookups, Packed, Past, Savings, Scope, Search, Tab } from '../types'
import { above, asked as takeNote, begin as remember, check, desk, FIXER, jot, takeOver } from './check'
import type { Desk } from './check'
import { k, usd } from './format'
import { gate } from './gate'
import { memory, note, refusal } from './guard'
import { asRecall, isElsewhere } from './lookup'
import { add, next as nextStep, NO_WORK } from './next'
import type { Step } from './next'

const PANE = 'amanu'
const PORT = '4747'
const RECALL = 'mcp__amanu-intelligence__recall'
const REFRESH_MS = 60_000
// The console's palette, from console-src/src/components/afterglow/theme.css
const C = {
  bg: '#0c0c0c', surface: '#141414', raised: '#1c1c1c', line: '#262626', strong: '#3a3a3a',
  text: '#ededed', muted: '#a1a1a1', faint: '#848484',
  amber: '#f0a63a', ink: '#0c0c0c', steel: '#8aa4c8', danger: '#e5484d',
} as const
const OPEN = { id: PANE, title: 'Savings', backgroundColor: C.bg } as const
const KINDS = [
  { name: 'Code', kind: 'code', color: C.steel },
  { name: 'Notes', kind: 'note', color: C.amber },
  { name: 'Sessions', kind: 'session', color: C.text },
] as const
const TRY = ['what did we decide', 'how to run the tests', 'known problems']
const LIMIT = 6
const IDLE: Search = { text: '', status: 'idle', hits: [] }

const savings = atom({ plugin: 'amanu-intelligence', key: 'savings' } as const, null, { shape: 'savings-2' })
const search = atom({ plugin: 'amanu-intelligence', key: 'search' } as const, IDLE, { shape: 'search-2' })
const NOT_TYPING = { text: '', isOpen: false }
const typed = atom({ plugin: 'amanu-intelligence', key: 'typed' } as const, NOT_TYPING, { shape: 'typed-1' })
const scope = atom({ plugin: 'amanu-intelligence', key: 'scope' } as const, '' as Scope)
const NO_RECENTS: string[] = []
const recents = atom({ plugin: 'amanu-intelligence', key: 'recents' } as const, NO_RECENTS)
const tab = atom({ plugin: 'amanu-intelligence', key: 'tab' } as const, 'live' as Tab)
const NO_ACTS: Act[] = []
const NO_TALLY: Record<string, number> = {}
const acts = atom({ plugin: 'amanu-intelligence', key: 'acts' } as const, NO_ACTS, { shape: 'acts-4' })
const tally = atom({ plugin: 'amanu-intelligence', key: 'tally' } as const, NO_TALLY, { shape: 'tally-1' })
const openAct = atom({ plugin: 'amanu-intelligence', key: 'openAct' } as const, '')
const NO_CONTEXT = { tokens: 0, window: 0 }
const context = atom({ plugin: 'amanu-intelligence', key: 'context' } as const, NO_CONTEXT, { shape: 'context-1' })
const NO_PAST: { job: Past[]; search: Past[] } = { job: [], search: [] }
const past = atom({ plugin: 'amanu-intelligence', key: 'past' } as const, NO_PAST, { shape: 'past-1' })
const only = atom({ plugin: 'amanu-intelligence', key: 'only' } as const, '' as '' | 'job' | 'search')
const NO_PACK: Packed[] = []
const packed = atom({ plugin: 'amanu-intelligence', key: 'packed' } as const, NO_PACK, { shape: 'packed-1' })
const NO_USAGE: Habits = { status: 'idle', audit: null }
const usage = atom({ plugin: 'amanu-intelligence', key: 'usage' } as const, NO_USAGE, { shape: 'usage-1' })
const NO_LIVE = { cost: 0, paid: 0, would: 0, replies: 0 }
const live = atom({ plugin: 'amanu-intelligence', key: 'live' } as const, NO_LIVE, { shape: 'live-1' })
const goal = atom({ plugin: 'amanu-intelligence', key: 'goal' } as const, '')
const work = atom({ plugin: 'amanu-intelligence', key: 'work' } as const, NO_WORK, { shape: 'work-1' })
const checked = atom({ plugin: 'amanu-intelligence', key: 'checked' } as const, null as Checking, { shape: 'checked-1' })
const skipped = atom({ plugin: 'amanu-intelligence', key: 'skipped' } as const, '')
const isWorking = atom({ plugin: 'amanu-intelligence', key: 'isWorking' } as const, false)
const isHidden = atom({ plugin: 'amanu-intelligence', key: 'isHidden' } as const, false)
const isServing = atom({ plugin: 'amanu-intelligence', key: 'isServing' } as const, false)

const headline = (s: Savings) => (s.saved < 0 ? `${usd(-s.saved)} extra` : `${usd(s.saved)} saved`)

const short = (model: string) => model.replace(/^claude-/, '').replace(/-\d{8}$/, '').replace(/\[.*$/, '')
const clip = (text: unknown) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 160) : '')

/** What a tool call was, from its own input. Only a short label is kept, and only for this session. */
function describe(tool: string, input: Record<string, unknown>): Pick<Act, 'kind' | 'name' | 'detail'> {
  if (tool === 'Skill') return { kind: 'skill', name: clip(input.skill).replace(/^.*:/, ''), detail: clip(input.args) }
  if (tool === RECALL) return { kind: 'recall', name: 'recall', detail: clip(input.exact ?? (Array.isArray(input.questions) ? input.questions[0] : '')) }
  if (tool === 'Grep' || tool === 'Glob') return { kind: 'grep', name: tool.toLowerCase(), detail: clip(input.pattern) }
  if (tool === 'Bash') {
    const command = clip(input.command)
    const asked = /recall\.py["']?\s+query\s+(?:["']([^"']+)["']|(.+))/.exec(command)
    if (asked) return { kind: 'recall', name: 'recall', detail: asked[1] ?? asked[2] ?? '' }
// a grep after a pipe only filters another command's output, so it is not a search
    const sought = /(?:^|&&|;)\s*(git grep|grep|rg|find)\s+(.*)/.exec(command)
    if (sought) return { kind: 'grep', name: sought[1] ?? 'grep', detail: /(["'])(.+?)\1/.exec(sought[2] ?? '')?.[2] ?? sought[2] ?? '' }
    return { kind: 'tool', name: 'bash', detail: clip(input.description) || command }
  }
  return { kind: 'tool', name: tool.replace(/^mcp__/, '').replace(/__/g, ' '), detail: clip(input.file_path ?? input.description ?? input.query) }
}

const isRunning = (a: Act) => (a.kind === 'agent' ? a.seconds === null : a.calls.length > 0)

/** The goal a prompt sets, or null to keep the one there is. A short reply such as "yes" sets none. */
function asGoal(text: string): string | null {
  // tagged blocks are what hooks and pastes add, not what the person asked for
  const said = clip(text.replace(/<([\w-]+)[^>]*>[\s\S]*?<\/\1>/g, ' '))
  const [, command, rest] = /^\/(\S+)\s*(.*)$/.exec(said) ?? [undefined, '', said]
  if (command === 'goal') return rest === 'clear' ? '' : rest || null
  return rest !== undefined && rest.split(' ').length >= 4 ? rest : null
}

/** Shows a call the moment it starts. A failure in these two must never touch Claude's own work. */
async function begin($: EngineInterface, id: string, tool: string, agentId: string | undefined, input: Record<string, unknown>) {
  try {
    const what = describe(tool, input)
    const at = await $.clock.now()
    await update($, acts, now => {
      const isOwned = agentId !== undefined && now.some(a => a.id === agentId)
      const list = isOwned ? now.map(a => (a.id === agentId ? { ...a, now: `${what.name} ${what.detail}` } : a)) : now
      if (isOwned && what.kind === 'tool') return list
      const last = list.at(-1)
      // a run of the same plain tool is one row
      if (last && what.kind === 'tool' && last.kind === 'tool' && last.name === what.name) {
        return [...list.slice(0, -1), { ...last, detail: what.detail, count: last.count + 1, calls: [...last.calls, id] }]
      }
      return [...list, { id, ...what, model: '', count: 1, kept: 0, found: null, spots: [], calls: [id], now: '', at, seconds: 0 }].slice(-60)
    })
  } catch {
    // the live view misses a row
  }
}

/** Closes the call. `output` is undefined for one that was refused or failed to run, which did no work. */
async function finish($: EngineInterface, id: string, tool: string, agentId: string | undefined, input: Record<string, unknown>, output: string | undefined) {
  try {
    const kind = output?.startsWith(FROM_INDEX) ? 'recall' : describe(tool, input).kind
    const owner = agentId === undefined ? undefined : (await read($, acts)).find(a => a.id === agentId)
    const model = owner?.model ?? short(await $.session.model())
    const kept = owner && output !== undefined ? output.length / 4 : 0 // four characters a token, as in scripts/bench.py
    const exact = /^(\d+) match(?:es)? in \d+ file/m.exec(output ?? '')
    const lines = kind === 'recall' && exact ? Number(exact[1]) : (output ?? '').split('\n').filter(l => (kind === 'recall' ? /^\S+:\d+ \[/.test(l) : l.trim() !== '')).length
    const spots = kind === 'recall' ? [...(output ?? '').matchAll(/^(\S+:\d+) \[/gm)].slice(0, 3).map(m => m[1] ?? '') : []
    await update($, acts, list => list.flatMap(a => {
      if (a.id === owner?.id) return [{ ...a, now: '', kept: a.kept + kept, count: a.count + (output === undefined ? 0 : 1) }]
      if (!a.calls.includes(id)) return [a]
      if (output === undefined && a.count === 1) return []
      return [{ ...a, kind: a.kind === 'grep' ? kind : a.kind, name: a.kind === 'grep' && kind === 'recall' ? 'recall' : a.name, model, found: kind === 'recall' || kind === 'grep' ? lines : null, spots, count: a.count - (output === undefined ? 1 : 0), calls: a.calls.filter(c => c !== id) }]
    }))
    const as = tool === 'Read' ? 'read' : kind === 'grep' && isElsewhere(tool, input, await $.session.root()) ? 'elsewhere' : kind
    if (output !== undefined) await update($, tally, t => ({ ...t, '#kept': (t['#kept'] ?? 0) + kept, [`#${as}`]: (t[`#${as}`] ?? 0) + 1, [`#${as}Out`]: (t[`#${as}Out`] ?? 0) + output.length / 4 }))
  } catch {
    // the row stays open until the turn ends
  }
}

type Usage = { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number; ephemeral_1h_input_tokens?: number }

// Input, cache read and output per million tokens, from scripts/savings.py so there is one price list
let prices: Record<string, [number, number, number]> = {}
let mainModel = ''

/** One reply in dollars at list price, or null for a model with no price. The same sum as cost() in savings.py. */
function price(model: string, u: Usage): number | null {
  const isLong = model === 'haiku-5-5' && u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens > 100_000
  const row = prices[isLong ? 'haiku-5-5 long' : model]
  if (!row) return null
  const hour = Math.min(u.ephemeral_1h_input_tokens ?? 0, u.cache_creation_input_tokens)
  return (u.input_tokens * row[0] + u.cache_read_input_tokens * row[1] + (u.cache_creation_input_tokens - hour) * row[0] * 1.25 + hour * row[0] * 2 + u.output_tokens * row[2]) / 1e6
}

/** Moves this session's figures after a reply, so they change while Claude works. */
async function tick($: EngineInterface, agentId: string | undefined, usage: (Usage & { model: string }) | null) {
  try {
    if (agentId === undefined && usage) mainModel = short(usage.model)
    const now = await $.session.usage()
    if (agentId === undefined) await update($, context, () => ({ tokens: now.context.tokens ?? 0, window: now.context.window }))
    const main = mainModel || short(await $.session.model())
    const paid = agentId !== undefined && usage ? price(short(usage.model), usage) : null
    const would = paid !== null && usage ? price(main, usage) : null
    await update($, live, l => ({
      cost: now.cost?.usd ?? l.cost,
      paid: l.paid + (would === null ? 0 : paid ?? 0),
      would: l.would + (would ?? 0),
      replies: l.replies + (would === null ? 0 : 1),
    }))
  } catch {
    // the figures wait for the next reply
  }
}

async function measure($: EngineInterface): Promise<void> {
  try {
    const root = await $.session.root()
    const ran = await $.process.run(['python3', `${$.plugin.root}/scripts/savings.py`, '--json', '--recent', '20', '--session', await $.session.id(), '--project', root])
    if (ran.exitCode !== 0) return
    const d = JSON.parse(ran.stdout)
    prices = d.prices ?? {}
    const next: Savings = {
      saved: d.saved_usd,
      pctOfSubagents: d.saved_pct_of_subagents,
      pctOfTotal: d.saved_pct_of_total,
      replies: d.subagent_replies,
      days: d.days,
      jobs: d.jobs,
      searches: d.searches,
      points: d.points ?? [],
      started: d.started ?? 0,
      lookups: d.lookups,
      ours: d.saved_by_this_plugins_agents_usd,
      routes: Object.entries(d.by_route as Record<string, { paid: number; would: number }>)
        .map(([name, r]) => ({ name, paid: r.paid, saved: r.would - r.paid }))
        .sort((a, b) => b.saved - a.saved)
        .slice(0, 5),
    }
    await update($, savings, () => next)
    await update($, past, () => d.recent ?? NO_PAST)
    await $.store.set(`savings ${root}`, next)
    // the log holds what this session did before the pane loaded, so the counters start from it
    const mine = d.session
    if (!mine) return
    await update($, live, l => (mine.replies > l.replies ? { ...l, paid: mine.paid, would: mine.would, replies: mine.replies } : l))
    await update($, tally, t => {
      const all: Record<string, number> = { ...t, '#kept': Math.max(t['#kept'] ?? 0, mine.kept), '#agent': Math.max(t['#agent'] ?? 0, mine.jobs) }
      for (const [kind, one] of Object.entries(mine.lookups as Lookups)) {
        if (one.n > (all[`#${kind}`] ?? 0)) Object.assign(all, { [`#${kind}`]: one.n, [`#${kind}Out`]: one.tokens })
      }
      return all
    })
  } catch {
    // no Python or no logs: the bar and pane say there is nothing to show
  }
}

/** This session's figure, or the last one for this project while the fresh one is still being worked out. */
async function figure($: EngineInterface): Promise<Savings | null> {
  const fresh = await read($, savings)
  if (fresh) return fresh
  try {
    return ((await $.store.get(`savings ${await $.session.root()}`)) as Savings | undefined) ?? null
  } catch {
    return null
  }
}

type Title = { kind: string; path: string; line: number; heading: string }
type Suggestion = { text: string; kind: string; path: string; line: number }

// Every heading and symbol in the project, held here so a keystroke filters a list and starts no process
let known: Title[] = []

async function learn($: EngineInterface): Promise<void> {
  try {
    const ran = await $.process.run(['python3', `${$.plugin.root}/amanu/recall.py`, 'titles', '--root', await $.session.root()])
    if (ran.exitCode === 0) known = (JSON.parse(ran.stdout) as [string, string, number, string][]).map(([kind, path, line, heading]) => ({ kind, path, line, heading }))
  } catch {
    // no suggestions, and searching still works
  }
}

/** Up to eight completions: the person's own searches, then headings that start with, contain, or hold every word typed, then file paths. */
function suggest(text: string, kind: Scope, mine: string[]): Suggestion[] {
  const want = text.trim().toLowerCase()
  if (!want) return []
  const words = want.split(/\s+/)
  const rank = (title: string, path = '') => {
    const name = title.toLowerCase()
    const i = name.indexOf(want)
    if (i === 0) return 0
    if (i > 0) return /\w/.test(name.charAt(i - 1)) ? 2 : 1
    return words.every(w => name.includes(w)) ? 3 : words.every(w => `${path} ${name}`.toLowerCase().includes(w)) ? 4 : 5
  }
  const own = mine.filter(m => m.toLowerCase() !== want && rank(m) < 5).slice(0, 2).map(m => ({ text: m, kind: 'recent', path: '', line: 0 }))
  const seen = new Set<string>()
  const found = known
    .filter(t => (kind === '' || t.kind === kind) && rank(t.heading, t.path) < 5)
    .sort((a, b) => rank(a.heading, a.path) - rank(b.heading, b.path) || a.heading.length - b.heading.length)
    .filter(t => !seen.has(t.path + t.heading) && seen.add(t.path + t.heading))

  return [...own, ...found.map(t => ({ text: t.heading, kind: t.kind, path: t.path, line: t.line }))].slice(0, 8)
}

/** The whole section or symbol at each `path:line`, as it is on disk now. */
async function sections($: EngineInterface, spots: string[]): Promise<Packed[]> {
  try {
    const root = await $.session.root()
    const ran = await $.process.run(['python3', `${$.plugin.root}/amanu/recall.py`, 'blocks', '--root', root, '--', ...spots])
    return ran.exitCode === 0 ? (JSON.parse(ran.stdout) as Packed[]) : []
  } catch {
    return []
  }
}

/** Puts a short name in the prompt box. The section it names goes to Claude with the prompt. */
async function pack($: EngineInterface, spot: string): Promise<void> {
  if ((await read($, packed)).some(p => p.spot === spot)) {
    await update($, packed, list => list.filter(p => p.spot !== spot))
    return
  }
  const found = await sections($, [spot])
  if (found.length > 0) await update($, packed, list => [...list.filter(p => p.spot !== spot), ...found])
  await $.prompt.fill({ text: `${spot} `, mode: 'append' })
}

async function keep($: EngineInterface, list: string[]): Promise<void> {
  await update($, recents, () => list)
  try {
    await $.store.set(`recents ${await $.session.root()}`, list)
  } catch {
    // they last for this session
  }
}

/** Searches. `picked` is the suggestion that was chosen, which then leads the results. */
async function find($: EngineInterface, text: string, picked?: Suggestion): Promise<void> {
  const asked = text.trim()
  if (!asked) {
    await update($, search, () => IDLE)
    await update($, typed, () => NOT_TYPING)
    return
  }
  await update($, typed, t => ({ ...t, isOpen: false }))
  const kind = await read($, scope)
  await update($, search, () => ({ text: asked, status: 'busy' as const, hits: [] }))
  let done: Search = { text: asked, status: 'failed', hits: [] }
  try {
    const root = await $.session.root()
    // `--` keeps a search that starts with a dash from being read as an option
    const ran = await $.process.run([
      'python3', `${$.plugin.root}/amanu/recall.py`, 'query', '--json', '-k', String(LIMIT), ...(kind ? ['--kind', kind] : []), '--root', root, '--', asked,
    ])
    if (ran.exitCode === 0) {
      const hits = (JSON.parse(ran.stdout) as Hit[]).map(hit => ({
        path: hit.path, line: hit.line, kind: hit.kind, heading: hit.heading ?? '', snippet: hit.snippet ?? '',
      }))
      if (picked?.path) {
        const isPicked = (hit: Hit) => hit.path === picked.path && hit.heading === picked.text
        const lead = hits.find(isPicked) ?? { path: picked.path, line: picked.line, kind: picked.kind, heading: picked.text, snippet: '' }
        hits.splice(0, hits.length, lead, ...hits.filter(hit => !isPicked(hit)).slice(0, LIMIT - 1))
      }
      done = { text: asked, status: 'done', hits }
    }
  } catch {
    // reported in the pane as a failed search
  }
  await update($, search, now => (now.text === asked ? done : now))
  if (done.status === 'done') await keep($, [asked, ...(await read($, recents)).filter(r => r !== asked)].slice(0, 6))
}

/** Runs the web console until the session ends. It opens the browser itself. */
const REPO = 'https://github.com/Amanuel2x/amanu-intelligence'
const AGENT_GUIDE = `${REPO}/blob/master/persistent/sentry-agent/README.md#setup`

/** Counts the prompt history. It reads every session log, so the last result shows until the new one is in. */
async function habits($: EngineInterface, isForced = false): Promise<void> {
  const now = await read($, usage)
  if (now.status === 'busy' || (now.status === 'done' && !isForced)) return
  let audit = now.audit
  try {
    audit ??= ((await $.store.get('usage')) as Audit | undefined) ?? null
  } catch {
    // nothing kept yet
  }
  await update($, usage, () => ({ status: 'busy' as const, audit }))
  try {
    const ran = await $.process.run(['python3', `${$.plugin.root}/scripts/audit.py`, '--json'], { cwd: await $.session.root() })
    if (ran.exitCode !== 0) throw new Error(ran.stderr)
    const fresh = JSON.parse(ran.stdout) as Audit
    await update($, usage, () => ({ status: 'done' as const, audit: fresh }))
    await $.store.set('usage', fresh)
  } catch {
    await update($, usage, u => (u.status === 'busy' ? { status: 'failed' as const, audit } : u))
  }
}

let portrait = ''

/** The About picture with its pixels joined into one path a colour, which is a fraction of the size to send. */
async function picture($: EngineInterface): Promise<string> {
  if (portrait) return portrait
  try {
    const svg = await $.fs.read(`${$.plugin.root}/assets/avatar.svg`)
    const paths = new Map<string, string>()
    for (const [, x, y, w, tall, fill] of svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#\w+)"/g)) {
      paths.set(fill ?? '', `${paths.get(fill ?? '') ?? ''}M${x} ${y}h${w}v${tall}h-${w}z`)
    }
    const body = [...paths].map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join('')
    if (body) portrait = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="160" height="160" shape-rendering="crispEdges">${body}</svg>`
  } catch {
    // About goes without its picture
  }
  return portrait
}

async function serve($: EngineInterface): Promise<void> {
  if (await read($, isServing)) {
    await $.process.run(['python3', '-m', 'webbrowser', `http://127.0.0.1:${PORT}`]).catch(() => undefined)
    return
  }
  await update($, isServing, () => true)
  try {
    const child = $.process.spawn({
      argv: ['python3', `${$.plugin.root}/scripts/console.py`, '--port', PORT],
      cwd: await $.session.root(),
    })
    let step = await child.next()
    while (!step.done) step = await child.next()
    // It exits at once when the port is taken, which is usually a console already running
    if (step.value.code) await $.process.run(['python3', '-m', 'webbrowser', `http://127.0.0.1:${PORT}`])
  } catch {
    $.ui.toast('The console could not start. Is Python 3 installed?')
  }
  await update($, isServing, () => false)
}

/** What to offer now, or null while Claude works and after it was taken or skipped. */
async function offer($: EngineInterface): Promise<Step | null> {
  const list = await read($, acts)
  if ((await read($, isWorking)) || list.some(isRunning)) return null
  const room = await read($, context)
  const step = nextStep(await read($, work), room.window > 0 ? (100 * room.tokens) / room.window : 0, list.length === 0 && (await read($, goal)) === '', await read($, checked), checkerFor(await $.session.model()))
  return step?.id === (await read($, skipped)) ? null : step
}

// Set once from the plugin's options. The person can name the model, and then it is used whatever the chat runs on.
let named = ''
const checkerFor = (model: string) => named || above(short(model))

/** Has the stronger model read the change. Shows it as a row, and adds it to the project's count. */
async function inspect($: EngineInterface, job: Desk, by: string) {
  const root = await $.session.root()
  const at = await $.clock.now()
  const id = `check-${at}`
  await update($, acts, list => [...list, { id, kind: 'check' as const, name: 'check', detail: 'reading the change', model: by, count: 1, kept: 0, found: null, spots: [], calls: [id], now: '', at, seconds: null }].slice(-60))
  const found = await check($, job, root, by, (await read($, work)).tests).catch(() => null)
  const said = found && (found.verdict === 'validated' ? 'found nothing wrong' : found.verdict === 'rejected' ? found.problem || 'not complete' : `not sure. ${found.problem}`)
  const now = await $.clock.now()
  await update($, acts, list => (found ? list.map(a => (a.id === id ? { ...a, calls: [], detail: said ?? '', seconds: Math.round((now - at) / 1000) } : a)) : list.filter(a => a.id !== id)))
  if (!found) return null
  await update($, checked, () => ({ verdict: found.verdict, right: found.right, problem: found.problem, by }))
  const cost = (found.usage && price(`${by}-5-6`, found.usage)) ?? 0
  await record($, root, list => [...list, { at, by, verdict: found.verdict, right: found.right, problem: found.problem, usd: cost, seconds: Math.round((now - at) / 1000), fix: null }])
  if (found.verdict === 'inconclusive') $.ui.toast(`${by} could not tell if the change is right. ${found.problem}`)
  return found
}

/** Keeps every verdict in the project, so anyone can see how often it was right and what it cost. */
async function record($: EngineInterface, root: string, change: (list: object[]) => object[]) {
  const path = `${root}/.amanu/checks.json`
  try {
    if (!(await $.fs.exists(`${root}/.amanu/.gitignore`))) await $.fs.write(`${root}/.amanu/.gitignore`, '*\n')
    const old: unknown = (await $.fs.exists(path)) ? JSON.parse(await $.fs.read(path)) : []
    await $.fs.write(path, `${JSON.stringify(change(Array.isArray(old) ? old : []).slice(-200), null, 1)}\n`)
  } catch {
    // the record misses one
  }
}

/** Passes a rejected change up and says what came of it, in words Claude can repeat to the person. */
async function escalate($: EngineInterface, job: Desk, found: NonNullable<Awaited<ReturnType<typeof inspect>>>, signal?: AbortSignal): Promise<string> {
  const root = await $.session.root()
  const done = await takeOver($, job, root, found, signal)
  await record($, root, list => list.map((c, i) => (i === list.length - 1 ? { ...c, fix: !done ? 'did not run' : done.isChanged ? 'changed' : 'left as it was', kept: done?.kept } : c)))
  const why = `${found.by} read the change and rejected it. ${found.problem}`
  if (!done) return `[Amanu check] ${why} The hand-off to ${found.by} did not run. Do not call this done. Tell the user what the check found, in two lines.`
  if (done.isChanged) await update($, checked, () => null)
  return `[Amanu check] ${why} ${found.by} then took over and ${done.isChanged ? `changed the files. Your version is kept in ${done.kept}` : 'left the files as they were'}. Its report follows.\n${done.report}\nChange nothing more. Tell the user in three lines at most what was wrong, what the files do now and which tests ran. Say that nobody has checked the second version.`
}

/** Does the step. A press sends the prompt itself, so a draft in the box stays as it is. */
async function take($: EngineInterface, step: Step, job: Desk): Promise<void> {
  await update($, skipped, () => step.id)
  const by = checkerFor(await $.session.model())
  if (by && /^(?:check|reject)-/.test(step.id)) {
    // not awaited, both outlast the time a press may take
    void (async () => {
      const found = await inspect($, job, by)
      if (!found) $.ui.toast('There is no code change in git to check.')
      else if (step.id.startsWith('reject')) await $.prompt.submit({ text: await escalate($, job, found) })
    })().catch(() => $.ui.toast('The check did not run.'))
    return
  }
  try {
    if (step.prompt !== null) {
      await $.prompt.submit({ text: step.prompt, asUser: true, consent: `Pressed ${step.label}` })
      if (step.id.startsWith('passed')) await update($, work, () => NO_WORK)
      return
    }
  } catch {
    await update($, skipped, () => '')
    $.ui.toast('That did not send. Try again when Claude is idle.')
    return
  }
  // not awaited, compacting can outlast the time a press may take
  void $.session.compact({}).then(done => { if ('skip' in done && done.skip) $.ui.toast(done.skip) }, () => { $.ui.toast('That did not start. Type /compact.') })
}

/** Closes the rows of agents that ended without saying so, such as one that was stopped. */
async function settle($: EngineInterface): Promise<void> {
  try {
    const running = new Set((await $.agent.list()).filter(a => ['running', 'idle', 'pending', 'waiting'].includes(a.status)).map(a => a.id))
    const now = await $.clock.now()
    await update($, acts, list => list.map(a => (a.kind === 'agent' && a.seconds === null && !running.has(a.id) ? { ...a, now: '', seconds: Math.round((now - a.at) / 1000) } : a)))
  } catch {
    // the rows wait for the next turn
  }
}

type Table = ElementTable

/** The moving line. The editor and the phone have no Client, so they go without. */
/** A figure that rolls to its next value on the terminal, and plain text elsewhere. */
function rolling($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], key: string, value: number, unit: 'usd' | 'tokens', color: string) {
  const face = (unit === 'usd' ? usd : k)(value)
  // terminal only: on desktop these stopped the pane from scrolling
  if (e.surface !== 'terminal') {
    const { Text } = $.ui.resolve(e)
    return <Text tabular weight="bold" color={color}>{face}</Text>
  }
  const { Client } = $.ui.resolve(e) as Pick<Elements['terminal'], 'Client'>
  return <Client key={`count-${key}`} module="./count.tsx" props={{ value, unit, color }} width={face.length} height={1} />
}

// The chart last drawn, kept until the totals move by a hundredth. A new picture makes the app load it again.
let drawn = { total: -1, started: 0, source: '' }

/** The two cost lines: before is the same work all on the main model, after is what ran. */
function lines($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], points: [number, number, number][], started: number) {
  const alt = `Cost over time. ${usd(points.at(-1)?.[2] ?? 0)} on the main model alone, ${usd(points.at(-1)?.[1] ?? 0)} with work handed off.`
  if (e.surface === 'terminal') {
    const { Client } = $.ui.resolve(e) as Pick<Elements['terminal'], 'Client'>
    return <Client key="chart" module="./chart.tsx" props={{ points, before: C.steel, after: C.amber, start: started }} width="100%" height={7} />
  }
  const { Svg } = $.ui.resolve(e) as Pick<Elements['desktop'], 'Svg'>
  // a set size, so the page keeps its height and its scroll position while the picture loads
  const size = { width: 340, height: 90 }
  const total = points.at(-1)?.[2] ?? 0
  if (drawn.source && drawn.started === started && Math.abs(total - drawn.total) < drawn.total / 100) return <Svg source={drawn.source} alt={alt} {...size} />
  const [w, tall, pad] = [640, 170, 4]
  const from = points[0]?.[0] ?? 0
  const span = Math.max(1, (points.at(-1)?.[0] ?? 1) - from)
  const top = Math.max(0.01, ...points.map(p => Math.max(p[1], p[2])))
  const x = (at: number) => (((at - from) / span) * (w - 2 * pad) + pad).toFixed(1)
  const y = (usd: number) => ((1 - usd / top) * (tall - 2 * pad) + pad).toFixed(1)
  const path = (which: 1 | 2) => points.map(p => `${x(p[0])},${y(p[which])}`).join(' ')
  const back = [...points].reverse().map(p => `${x(p[0])},${y(p[1])}`).join(' ')
  const mark = started > from ? `<line x1="${x(started)}" x2="${x(started)}" y1="0" y2="${tall}" stroke="${C.strong}" stroke-width="2" stroke-dasharray="4 5"/>` : ''
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${tall}" viewBox="0 0 ${w} ${tall}">`
    + [0.25, 0.5, 0.75].map(f => `<line x1="0" x2="${w}" y1="${tall * f}" y2="${tall * f}" stroke="${C.line}"/>`).join('')
    + `${mark}<polygon points="${path(2)} ${back}" fill="${C.steel}" fill-opacity="0.12"/>`
    + `<polyline points="${path(2)}" fill="none" stroke="${C.steel}" stroke-width="3" stroke-linejoin="round"/>`
    + `<polyline points="${path(1)}" fill="none" stroke="${C.amber}" stroke-width="3" stroke-linejoin="round"/></svg>`
  drawn = { total, started, source }
  return <Svg source={source} alt={alt} {...size} />
}

function pulse($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], width: number | string, isBusy: boolean) {
  if (e.surface !== 'terminal' && e.surface !== 'desktop') return null
  const { Client } = $.ui.resolve(e) as Pick<Elements['desktop'], 'Client'>
  return <Client key="pulse" module="./pulse.tsx" props={{ isBusy }} width={width} height={1} />
}

/** The console's repeated pieces, built from the drawing surface's own elements. */
function parts(Box: Table['Box'], Button: Table['Button'], Text: Table['Text'], isTerminal: boolean) {
  return {
    Rule: () => (isTerminal ? null : <Box width="100%" height={0.06} backgroundColor={C.line} />),
    Chip: (key: string, label: string, onPress: () => unknown, isOn = false, pad = 1.5) => (
      <Button key={key} label={label} plain onPress={async () => { await onPress() }}>
        <Box
          key={`${key}-face`} paddingX={pad} paddingY={isTerminal ? 0 : 0.5}
          backgroundColor={isOn ? C.amber : C.surface}
          {...(isOn ? {} : { hover: { backgroundColor: C.strong } })}
        >
          <Text weight="semibold" color={isOn ? C.ink : C.text}>{label}</Text>
        </Box>
      </Button>
    ),
    /** Square ticks, filled up to value. */
    Meter: (value: number, max: number, count: number, color: string) => {
      const filled = value <= 0 ? 0 : Math.min(count, Math.max(1, Math.round((value / max) * count)))
      if (isTerminal) {
        return <Text wrap="clip" color={color}>{'■'.repeat(filled)}<Text color={C.strong}>{'■'.repeat(count - filled)}</Text></Text>
      }
      return (
        <Box width="100%" gap={0.25}>
          {Array.from({ length: count }, (_, i) => (
            <Box key={`tick-${i}`} flexGrow={1} height={0.6} backgroundColor={i < filled ? color : C.raised} />
          ))}
        </Box>
      )
    },
  }
}

// Prompts that ask for something in the project to be found
const LOOKUP = /\b(where|which (file|function|part)|how (does|do|is|are)|find|look (for|up|at|into)|search|locate|what (does|handles|calls))\b/i

const FROM_INDEX = 'Answered from the project index'

export const register: Register = (on, options) => {
  // ponytail: kept in the module, so a reload or a resumed session asks for one more look
  const seen = options.guard === false ? null : memory()
  const job = desk()
  named = typeof options.checkModel === 'string' && /^[\w.[\]-]{3,60}$/.test(options.checkModel) ? options.checkModel : ''
  const plan = options.chooser === true ? gate() : null // off by default, it costs more and no gain is shown yet
  let measuredAt = 0
  let greps = 0 // main-chat searches by grep since recall was last used
  const answered = new Set<string>() // searches recall has answered. Sent again word for word, one runs as written.
  let python: Promise<boolean> | undefined // without Python there is no recall, so Grep stays

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'amanu-console', description: 'Open the savings pane beside the chat' })
    await $.tool.register({
      name: 'recall',
      title: 'Recall',
      description: 'The search for this project. It replaces Grep. Pass questions for "where is X", "how does X work" and "what did we decide about X": it returns ranked `path:line [kind] heading` over code symbols, notes and past sessions, then the numbered source of the top symbols. Pass exact for a regex or every occurrence: it returns every match by file and line, with the enclosing symbol. Answer from what it returns, and open a file only for lines it does not show.',
      inputSchema: {
        type: 'object',
        properties: {
          questions: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4, description: 'The question, then 1 or 2 rewordings with terms the code or docs would use.' },
          exact: { type: 'string', description: 'A regex to match line by line, in place of questions.' },
          path: { type: 'string', description: 'With exact, one file or folder to search.' },
          glob: { type: 'string', description: 'With exact, a file filter such as *.{ts,tsx}.' },
          ignoreCase: { type: 'boolean', description: 'With exact.' },
          context: { type: 'integer', description: 'With exact, lines to show around each match.' },
        },
      },
      isDeferred: false,
      isReadOnly: true,
      isConcurrencySafe: true,
    }).catch(() => undefined) // without it the recall skill still works
    await update($, isServing, () => false)
    await update($, isWorking, () => false)
    await update($, usage, u => (u.status === 'busy' ? { ...u, status: 'idle' as const } : u))
    await update($, search, q => (q.status === 'busy' ? IDLE : q))
    if ((await read($, tab)) === 'usage') void habits($)
    void settle($)
    // a reload can leave calls that will never be closed
    await update($, acts, list => list.map(a => (a.calls.length > 0 ? { ...a, calls: [] } : a)))
    measuredAt = await $.clock.now()
    void measure($)
    void learn($)
    try {
      const mine = await $.store.get(`recents ${await $.session.root()}`)
      if (Array.isArray(mine)) await update($, recents, () => mine.filter((m): m is string => typeof m === 'string'))
    } catch {
      // the list starts empty
    }
    if (options.openPane !== false) void $.ui.open(OPEN)

    return next(e)
  })

  on('command.run', { command: 'amanu-console' }, async $ => {
    await update($, isHidden, () => false)
    await $.ui.open(OPEN)
    void measure($)

    return { text: 'Pane opened.' }
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny === undefined && started.agentId !== undefined) {
      const act: Act = {
        id: started.agentId, kind: 'agent', name: (e.subagentType ?? 'agent').replace(/^.*:/, ''), detail: clip(e.description),
        model: short(started.model), count: 0, kept: 0, found: null, spots: [], calls: [], now: '', at: await $.clock.now(), seconds: null,
      }
      // a resumed agent keeps its one row
      await update($, acts, list => [...list.filter(a => a.id !== act.id), act].slice(-60))
      await update($, tally, t => ({ ...t, '#agent': (t['#agent'] ?? 0) + 1 }))
    }

    return started
  })

  on('prompt.submit', async ($, e, next) => {
    seen?.newPrompt()
    const extra: string[] = []
    // only what the person typed, not a notification or another agent's message
    if (!e.isMeta && ['composer', 'bridge', 'sdk', 'unclassified'].includes(e.origin.kind)) {
      const picked = await read($, packed)
      const asked = asGoal(picked.reduce((text, p) => text.replace(p.spot, ''), e.text).trim())
      if (asked !== null) void update($, goal, () => asked)
      takeNote(job, e.text)
      const first = plan?.prompt(e.text, $.plugin.root)
      if (first) extra.push(first)
      if (picked.length > 0) {
        // a name taken back out of the box takes its section with it
        const named = picked.filter(p => e.text.includes(p.spot))
        const now = named.length > 0 ? await sections($, named.map(p => p.spot)) : []
        const texts = named.map(p => (now.find(n => n.spot === p.spot) ?? p).text)
        if (texts.length > 0) extra.push(`Sections the user attached, read from disk just now. Work from these and do not reopen the files for them.\n${texts.join('\n')}`)
        await update($, packed, () => NO_PACK)
      } else if (LOOKUP.test(e.text)) {
        extra.push(`To find where or how something works in this project, call ${RECALL} first. It answers in one call with the source. For an exact string or every occurrence pass it as exact.`)
      }
    }

    return next(extra.length > 0 ? { ...e, context: [...(e.context ?? []), ...extra] } : e)
  })

  // Passes the reply through untouched and counts it once it is complete
  on('turn.step', async function* ($, e, next) {
    const done = yield* next(e)
    void tick($, e.agentId, done.usage)

    return done
  })

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) void update($, isWorking, () => true)

    return next(e)
  })

  on('session.compact', async (_, e, next) => {
    const ran = await next(e)
    plan?.compacted()
    return ran
  })

  on('tool.call', async ($, e, next) => {
    const input = e as unknown as Record<string, unknown>
    const wait = e.agentId === undefined ? plan?.call(e.tool, input) : null
    if (wait) return { deny: wait }
    if (e.tool === 'Agent') {
      const ran = await next(e)
      if (seen && ran.deny === undefined) note(seen, { tool: 'Agent', input: { prompt: '' }, root: '', cwd: '' }, ran.text ?? '', true)
      return ran
    }
    const call = { tool: e.tool as string, input, root: await $.session.root(), cwd: await $.session.cwd() }
    const why = seen && await refusal(seen, call, path => $.fs.exists(path))
    // git remembers the files as they were before the first change, so the check reads this request's work and nothing else
    if (!why && /^(?:Edit|MultiEdit|Write|NotebookEdit|Bash)$/.test(call.tool)) {
      try {
        if (checkerFor(await $.session.model())) await remember($, job, call.root)
      } catch {
        // no check this time. The guard above still holds
      }
    }
    if (why) {
      // the stop stands even when its row cannot be drawn
      void $.clock.now().then(at => {
        const act: Act = { id: e.tool_use_id, kind: 'guard', name: 'Stopped', detail: clip(input.command ?? input.file_path ?? input.notebook_path), model: '', count: 1, kept: 0, found: null, spots: [why.replace('[Amanu guard] ', '')], calls: [], now: '', at, seconds: 0 }
        return update($, acts, list => [...list, act].slice(-60))
      }).catch(() => undefined)
      return { deny: why }
    }
    const begun = begin($, e.tool_use_id, e.tool, e.agentId, input) // not awaited, so the call never waits for the drawing
    let output: string | undefined
    try {
      const ran = await next(e)
      if (ran.deny === undefined) {
        output = ran.text ?? ''
        if (e.agentId === undefined) plan?.ran(e.tool, input, ran.isError !== true)
        if (seen) note(seen, call, output, ran.isError !== true)
        const said = output
        if (e.agentId === undefined) jot(job, call.tool, input, said, ran.isError !== true, call.root)
        if (/^(?:Edit|MultiEdit|Write|NotebookEdit)$/.test(call.tool) && !ran.isError) void update($, checked, () => null)
        void update($, work, w => add(w, call.tool, input, said, ran.isError !== true, call.root))
        const { kind } = describe(e.tool, input)
        const isAnswered = output.startsWith(FROM_INDEX)
        if (kind === 'recall') greps = 0
        // Said after the first grep and then every sixth, so it steers without nagging
        if (kind === 'grep' && !isAnswered && !isElsewhere(e.tool, input, await $.session.root()) && e.agentId === undefined && ran.isError === undefined && ++greps % 6 === 1) {
          return { ...ran, context: [...(ran.context ?? []), `Search this project with ${RECALL}, not grep. Pass questions for "where is" and "how does", and exact for a regex or every occurrence. It costs fewer tokens.`] }
        }
        if (e.tool === 'SetGoal' && !ran.isError) void update($, goal, () => clip(input.condition))
      }

      return ran
    } finally {
      void begun.then(() => finish($, e.tool_use_id, e.tool, e.agentId, input, output))
    }
  })

  // The main chat searches with recall, so it is not offered Grep. Other agents may have no recall and keep it.
  on('tool.offer', { tool: 'Grep' }, async ($, e, next) => {
    if (options.recallFirst === false || e.agentId !== undefined) return next(e)
    python ??= $.process.run(['python3', '--version']).then(ran => ran.exitCode === 0, () => false)
    return (await python) ? { isOffered: false } : next(e)
  })

  // A grep of this project that is still sent gets recall's answer: every match, in fewer tokens. It comes after the
  // permission check and says what it is. What recall.py cannot answer in full runs as written.
  on('tool.run', async ($, e, next) => {
    const tool: string = e.tool
    if (options.recallFirst === false || (tool !== 'Grep' && tool !== 'Bash')) return next(e)
    const input = e as unknown as Record<string, unknown>
    const args = asRecall(tool, input, await $.session.cwd())
    const same = JSON.stringify(args)
    if (args === null || answered.has(same)) return next(e)
    const [way = '', ...rest] = args
    const ran = await $.process.run(['python3', `${$.plugin.root}/amanu/recall.py`, way, '--root', await $.session.root(), ...rest]).catch(() => null)
    if (ran === null || ran.exitCode !== 0 || ran.stdout.trim() === '' || ran.isStdoutTruncated) return next(e)
    answered.add(same)
    const text = `${FROM_INDEX} by the amanu-intelligence plugin in place of grep. Every match is listed, with text for the first ones. Files git ignores are left out.\n${ran.stdout.trim()}`
    const result = tool === 'Bash'
      ? { stdout: text, stderr: '', interrupted: false }
      : { mode: 'content', numFiles: 0, filenames: [], content: text, numLines: text.split('\n').length }

    return { result, content: [{ type: 'text', text }] } as never
  })

  // tool.run comes after the permission check, so the person's own rules still decide
  on('tool.run', { tool: 'mcp__amanu-intelligence__recall' }, async ($, e) => {
    // A call that throws here leaves the tool with no answer at all, so a slow or missing Python is said instead
    const search = async (args: string[]) => $.process.run(['python3', `${$.plugin.root}/amanu/recall.py`, args[0] ?? '', '--root', await $.session.root(), ...args.slice(1)], { timeoutMs: 28_000 })
      .catch((err: unknown) => ({ exitCode: 1, stdout: '', stderr: `It took too long or could not start. ${String(err).slice(0, 200)}` }))
    const { questions, ...input } = e as unknown as { questions?: unknown; exact?: unknown; path?: unknown; glob?: unknown; ignoreCase?: unknown; context?: unknown }
    if (typeof input.exact === 'string' && input.exact !== '') {
      const args = asRecall('Grep', { pattern: input.exact, output_mode: 'content', path: input.path, glob: input.glob, '-i': input.ignoreCase, '-C': input.context }, '') ?? []
      const ran = await search(args)
      return { result: ran.exitCode === 0 ? ran.stdout.trim() : `Recall could not search that. ${ran.exitCode === 4 ? 'The pattern took too long.' : ran.stderr.trim().slice(-300)} Run grep in Bash for it.` }
    }
    const asked = Array.isArray(questions) ? questions.filter((q): q is string => typeof q === 'string' && q.trim() !== '').slice(0, 4) : []
    if (asked.length === 0) return { result: 'Pass questions, or exact.' }
    const ran = await search(['query', '--source', '--', ...asked])

    return { result: ran.exitCode === 0 ? ran.stdout.trim() || 'No hits. Try other words, or pass exact.' : `Recall did not run. Use grep in Bash. ${ran.stderr.trim().slice(-300)}` }
  })

  // The plugin starts this agent itself, so the model is not told about it and pays nothing for it
  on('agent.offer', async (_, e, next) => (e.agent === FIXER ? { isOffered: false } : next(e)))

  // Before the answer stands, a stronger model reads the change. A rejected one is passed up once.
  on('classic.Stop', async ($, e, next) => {
    const ran = await next(e)
    if (options.check !== true || ran.block !== undefined || e.stop_hook_active || job.isDone) return ran
    job.isDone = true // once a request, so a fix is never checked round and round
    try {
      const by = checkerFor(await $.session.model())
      const found = by && await inspect($, job, by)
      return found && found.verdict === 'rejected' ? { ...ran, block: await escalate($, job, found, next.signal) } : ran
    } catch {
      return ran // no check, and nothing claims there was one
    }
  })

  on('turn.complete', async ($, e, next) => {
    const now = await $.clock.now()
    if (e.agentId !== undefined) {
      job.answers.set(e.agentId, e.answer)
      const report = e.answer.length / 4 // this part did reach the chat that asked
      await update($, acts, list => list.map(a => (a.id === e.agentId ? { ...a, seconds: Math.round((now - a.at) / 1000), kept: a.kept - report } : a)))
      await update($, tally, t => ({ ...t, '#kept': (t['#kept'] ?? 0) - report }))
    } else {
      plan?.done()
      await update($, isWorking, () => false)
      await tick($, undefined, null)
      if (e.reason === 'aborted') await update($, acts, list => list.map(a => (a.calls.length > 0 ? { ...a, calls: [] } : a)))
      await settle($)
    }
    if (e.agentId === undefined && now - measuredAt > REFRESH_MS) {
      measuredAt = now
      void measure($)
    }

    return next(e)
  })

  // Escape closes the suggestions first. With none showing it does what it always does.
  on('ui.key', { component: 'Pane', requestId: PANE, key: 'escape' }, async ($, e, next) => {
    const t = await read($, typed)
    if (!t.isOpen || (await read($, tab)) !== 'recall') return next(e)
    await update($, typed, () => ({ ...t, isOpen: false }))

    return {}
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (options.band === false || e.props.hasSurvey || (await read($, isHidden))) return next(e)
    const s = await figure($)
    const { Box, Button, Text } = $.ui.resolve(e)
    const { Chip } = parts(Box, Button, Text, e.surface === 'terminal')
    const has = s !== null && s.replies > 0
    const lead = (await read($, acts)).filter(isRunning).at(-1)
    const kept = (await read($, tally))['#kept'] ?? 0
    const aim = await read($, goal)
    const here = await read($, live)
    const gained = here.would - here.paid
    const step = await offer($)
    const money = gained >= 0.005 ? `${usd(gained)} saved now` : has ? headline(s) : kept >= 500 ? `${k(kept)} tokens saved` : ''
    const isNarrow = e.props.bodyColumns < 80
    const openAt = async (where: Tab) => {
      if (where === 'recall') void learn($)
      await update($, tab, () => where)
      await $.ui.open(OPEN)
    }

    return (
      <Box
        mono width="100%" justifyContent="space-between" alignItems="stretch" gap={2} backgroundColor={C.bg}
        {...(e.surface === 'terminal' ? {} : { borderStyle: 'single', borderColor: C.line })}
      >
        <Box alignItems="center" gap={2} flexShrink={1} paddingX={1}>
          {pulse($, e, 8, (await read($, isWorking)) || lead !== undefined)}
          {(money !== '' || here.cost > 0) && !(isNarrow && step) && <Box flexShrink={step ? 1 : 0}>
            <Text wrap="end" color={gained < 0.005 && has && s.saved < 0 ? C.danger : C.amber} weight="bold">
              {money}
              {gained < 0.005 && has && <Text color={C.faint} weight="regular"> {s.days}d est.</Text>}
              {here.cost > 0 && !step && <Text color={C.muted} weight="regular">  {usd(here.cost)} spent</Text>}
            </Text>
          </Box>}
          {lead ? (
            <Text wrap="end" color={C.muted}>
              <Text color={C.amber}>▶ {lead.name}</Text>{lead.kind === 'agent' ? ` on ${lead.model}` : ''} {lead.now || lead.detail}
            </Text>
          ) : step ? (
            <Box flexShrink={0}><Text color={C.text}>{step.say}</Text></Box>
          ) : aim ? (
            <Text wrap="end" color={C.muted}><Text color={C.faint}>Goal</Text> {aim}</Text>
          ) : (
            <Text wrap="end" color={C.muted}>Search code, notes and past sessions. No prompt needed.</Text>
          )}
        </Box>
        <Box flexShrink={0}>
          {step ? Chip('next', step.label, () => take($, step, job), true) : Chip('search', 'Search', () => openAt('recall'), true)}
          {Chip('open', 'Open', () => openAt('live'))}
          {Chip('hide', 'Hide', () => update($, isHidden, () => true))}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Link, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const { Chip, Meter, Rule } = parts(Box, Button, Text, isTerminal)
    const s = await figure($)
    const has = s !== null && s.replies > 0

    if (e.props.placement === 'widget') {
      return (
        <Box mono backgroundColor={C.bg} paddingX={1} gap={1}>
          <Text color={C.amber} weight="bold">{has ? headline(s) : 'Savings'}</Text>
        </Box>
      )
    }

    const now = await read($, tab)
    const q = await read($, search)
    const serving = await read($, isServing)
    // Every section runs edge to edge; hairlines part them, so nothing floats in a margin
    const inset = { paddingX: 1.5, paddingY: isTerminal ? 0 : 0.7 } as const
    const grid = { width: '100%', gap: isTerminal ? 1 : 0.15, backgroundColor: C.line } as const
    const title = (head: string, sub: string, color: string = C.text) => (
      <Box flexDirection="column" {...inset}>
        <Text size="title" weight="bold" color={color}>{head}</Text>
        {sub !== '' && <Text color={C.muted}>{sub}</Text>}
      </Box>
    )

    const cell = (name: string, value: string | JSX.Element, meter: JSX.Element | null, color: string) => (
      <Box key={name} flexDirection="column" flexGrow={1} flexShrink={1} width="33%" gap={isTerminal ? 0 : 0.4} {...inset} backgroundColor={C.surface}>
        <Box justifyContent="space-between" gap={1}>
          <Text color={C.text} wrap="truncate-end">{name}</Text>
          {typeof value === 'string' ? <Text color={color} weight="bold" tabular>{value}</Text> : value}
        </Box>
        {meter}
      </Box>
    )

    const most = Math.max(0.01, ...(s?.routes ?? []).map(r => Math.abs(r.saved)))
    const here = await read($, live)
    const room = await read($, context)
    const gained = here.would - here.paid
    const looked = await read($, tally)

    /** Recall, grep and opened files side by side, in columns that hold still while the figures move. */
    const lookupTable = (head: string, of: Lookups) => {
      const ways = [
        { id: 'recall', name: 'Recall', ...of.recall, color: C.amber },
        { id: 'grep', name: 'Grep', ...of.grep, color: C.muted },
        { id: 'read', name: 'Open file', ...of.read, color: C.muted },
      ]
      const most = Math.max(1, ...ways.map(w => (w.n ? w.tokens / w.n : 0)))
      return ways.some(w => w.n > 0) && (
        <Box flexDirection="column" width="100%">
          {Rule()}
          <Box flexDirection="column" gap={isTerminal ? 0 : 0.5} {...inset}>
            <Box width="100%" gap={1}>
              <Box flexGrow={1} flexShrink={1}><Text color={C.text} weight="semibold" wrap="end">{head}</Text></Box>
              <Box width={isTerminal ? 6 : 4} flexShrink={0} justifyContent="flex-end"><Text size="caption" color={C.faint}>calls</Text></Box>
              <Box width={isTerminal ? 11 : 7} flexShrink={0} justifyContent="flex-end"><Text size="caption" color={C.faint}>tokens each</Text></Box>
            </Box>
            {ways.map(w => (
              <Box key={`way-${w.id}`} width="100%" gap={1} alignItems="center">
                <Box width={isTerminal ? 10 : 7} flexShrink={0}><Text color={w.color}>{w.name}</Text></Box>
                <Box flexGrow={1} flexShrink={1}>{Meter(w.n ? w.tokens / w.n : 0, most, 12, w.id === 'recall' ? C.amber : C.steel)}</Box>
                <Box width={isTerminal ? 6 : 4} flexShrink={0} justifyContent="flex-end">{rolling($, e, `${head}-${w.id}-n`, w.n, 'tokens', C.muted)}</Box>
                <Box width={isTerminal ? 11 : 7} flexShrink={0} justifyContent="flex-end">{w.n ? rolling($, e, `${head}-${w.id}`, w.tokens / w.n, 'tokens', w.color) : <Text color={C.faint}>none yet</Text>}</Box>
              </Box>
            ))}
          </Box>
        </Box>
      )
    }
    const one = (kind: string) => ({ n: looked[`#${kind}`] ?? 0, tokens: looked[`#${kind}Out`] ?? 0 })
    const searching = () => lookupTable('This session', { recall: one('recall'), grep: one('grep'), read: one('read') })

    const benchmark = (points: [number, number, number][], started: number) => {
      const last = points.at(-1)
      if (!last) return null
      const day = (at: number) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric' }).replace(' at ', ', ')
      const side = (name: string, what: string, value: number, color: string) => (
        <Box key={name} width="100%" gap={1}>
          <Box width={10} flexShrink={0}><Text color={color} weight="bold" wrap="clip">━ {name}</Text></Box>
          <Box flexGrow={1} flexShrink={1}><Text color={C.muted} wrap="end">{what}</Text></Box>
          <Box flexShrink={0}>{rolling($, e, `line-${name}`, value, 'usd', color)}</Box>
        </Box>
      )
      return (
        <Box flexDirection="column" width="100%">
          {Rule()}
          <Box flexDirection="column" gap={isTerminal ? 0 : 0.5} {...inset}>
            {side('Before', 'all on your main model', last[2], C.steel)}
            {side('After', 'with work handed off', last[1], C.amber)}
            {lines($, e, points, started)}
            <Box width="100%" justifyContent="space-between" gap={1}>
              <Text size="caption" color={C.faint}>{day(points[0]?.[0] ?? 0)}</Text>
              <Text size="caption" color={C.faint}>{day(last[0])}</Text>
            </Box>
            <Text size="caption" color={C.faint}>{started > (points[0]?.[0] ?? 0) ? `┆ Plugin first used ${day(started)}. ` : ''}Same tokens, priced both ways.</Text>
          </Box>
        </Box>
      )
    }
    const sessionView = () => (
      <Box flexDirection="column">
        {title(`${usd(here.cost)} this session.`, gained >= 0.005
          ? `Handing work off saved ${usd(gained)}. It would be ${usd(here.cost + gained)} on your main model alone.`
          : here.replies > 0 && gained <= -0.005 ? `Subagents cost ${usd(-gained)} more than your main model would have.` : 'At list prices. Savings show here once Claude hands work off.', C.amber)}
        {Rule()}
        <Box {...grid}>
          {cell('Saved now', rolling($, e, 'saved', gained, 'usd', gained < 0 ? C.danger : C.amber), Meter(Math.max(0, gained), Math.max(0.01, here.cost + gained), 8, C.amber), gained < 0 ? C.danger : C.amber)}
          {cell('Kept out', rolling($, e, 'kept', Math.max(0, looked['#kept'] ?? 0), 'tokens', C.steel), Meter(Math.max(0, looked['#kept'] ?? 0), Math.max(1, (looked['#kept'] ?? 0) + (room.tokens || 0)), 8, C.steel), C.steel)}
        </Box>
        {searching()}
        {Rule()}
        {monthView()}
      </Box>
    )
    const monthView = () => has ? (
      <Box flexDirection="column">
        {title(`${headline(s)}.`, `By sending work to cheaper models. Last ${s.days} days.${s.ours ? ` This plugin's own agents saved ${usd(s.ours)} of it.` : ''}`, s.saved < 0 ? C.danger : C.amber)}
        {benchmark(s.points ?? [], s.started ?? 0)}
        {s.lookups && lookupTable(`Last ${s.days} days`, s.lookups)}
        {Rule()}
        <Box {...grid}>
          {cell('Subagents', `${s.pctOfSubagents.toFixed(0)}%`, Meter(s.pctOfSubagents, 100, 8, C.amber), C.amber)}
          {cell('Everything', `${s.pctOfTotal.toFixed(0)}%`, Meter(s.pctOfTotal, 100, 8, C.steel), C.steel)}
        </Box>
        <Box flexDirection="column" width="100%">
          {s.routes.map((r, i) => {
            const color = r.saved < 0 ? C.danger : i === 0 ? C.amber : C.steel
            const [from, to] = r.name.split(' -> ')
            return (
              <Box key={r.name} flexDirection="column">
                {Rule()}
                <Box flexDirection="column" gap={isTerminal ? 0 : 0.4} {...inset}>
                  <Box justifyContent="space-between" gap={1}>
                    <Text wrap="truncate-end" color={C.faint}>{from} <Text color={color}>❯</Text> <Text color={C.text}>{to}</Text></Text>
                    <Text tabular weight="bold" color={color}>{usd(r.saved)}</Text>
                  </Box>
                  {Meter(Math.abs(r.saved), most, 24, color)}
                </Box>
              </Box>
            )
          })}
        </Box>
        {Rule()}
        <Box {...inset}>
          <Text size="caption" color={C.faint}>
            {s.replies} subagent replies. Estimate at API list prices, assuming the main model would use the same tokens.
          </Text>
        </Box>
      </Box>
    ) : (
      title('Nothing to count yet.', 'No subagent work in this project so far. The number shows up after the first one.')
    )

    const list = await read($, acts)
    const counts = await read($, tally)
    const opened = await read($, openAct)
    const aim = await read($, goal)
    const kept = counts['#kept'] ?? 0
    const full = room.window > 0 ? (100 * room.tokens) / room.window : 0
    const without = room.window > 0 ? (100 * (room.tokens + kept)) / room.window : 0
    const COLOR = { agent: C.amber, recall: C.amber, skill: C.steel, grep: C.faint, tool: C.faint, guard: C.danger, check: C.amber } as const

    const row = (a: Act) => {
      const color = COLOR[a.kind]
      const isOpen = opened === a.id
      const isLive = isRunning(a)
      const tail = isLive && a.kept < 100 ? 'now' : a.kind === 'guard' || a.kind === 'check' ? '' : a.kind === 'agent' ? (a.kept >= 100 ? `${k(a.kept)} kept out` : `${a.seconds}s`) : a.found !== null ? `${a.found} ${a.kind === 'recall' ? 'hit' : 'line'}${a.found === 1 ? '' : 's'}` : a.count > 1 ? `x${a.count}` : ''
      return (
        <Box key={a.id} flexDirection="column" width="100%">
          {Rule()}
          <Button key={`act-${a.id}`} label={`${a.name} ${a.detail}`} plain onPress={() => update($, openAct, () => (isOpen ? '' : a.id))}>
            <Box key={`face-${a.id}`} width="100%" gap={1} paddingX={1.5} paddingY={isTerminal ? 0 : 0.45} hover={{ backgroundColor: C.raised }}>
              <Text color={isLive ? C.amber : color}>{isLive ? '▶' : a.kind === 'agent' || a.kind === 'recall' || a.kind === 'guard' || a.kind === 'check' ? '■' : '□'}</Text>
              <Box flexGrow={1} flexShrink={1}>
                <Text wrap="end" color={C.muted}><Text color={a.kind === 'tool' || a.kind === 'grep' ? C.muted : C.text} weight="semibold">{a.name}</Text>{a.kind === 'agent' ? <Text color={C.steel}> {a.model}</Text> : ''} {a.now ? <Text color={C.amber}>{a.now}</Text> : a.detail}</Text>
              </Box>
              <Box flexShrink={0}><Text color={isLive || a.kept >= 100 ? C.amber : C.faint} tabular>{tail}</Text></Box>
            </Box>
          </Button>
          {a.spots.length > 0 && !isOpen && (
            <Box paddingX={3} width="100%"><Text size="caption" wrap="end" color={C.steel}>{a.spots.join('  ')}</Text></Box>
          )}
          {isOpen && (
            <Box flexDirection="column" gap={isTerminal ? 0 : 0.4} {...inset} backgroundColor={C.surface}>
              {a.detail !== '' && <Text color={C.text}>{a.detail}</Text>}
              {a.kind === 'guard' ? <Text color={C.muted}>{a.spots.join(' ')}</Text> : <Text color={C.muted}>
                {isLive ? 'Running' : 'Ran'}{a.model ? <Text> on <Text color={C.amber}>{a.model}</Text></Text> : ''}{a.kind === 'agent' ? `, ${a.count} tool calls, ${isLive ? 'still working' : `${a.seconds}s`}` : ''}
              </Text>}
              {a.kind === 'recall' && Chip(`again-${a.id}`, 'See what it found', async () => {
                await update($, tab, () => 'recall' as const)
                void find($, a.detail)
              }, true)}
            </Box>
          )}
        </Box>
      )
    }

    const gauge = (name: string, percent: number, color: string) => (
      <Box key={name} gap={1} alignItems="center" width="100%">
        <Box width={17} flexShrink={0}><Text color={C.text}>{name}</Text></Box>
        <Box flexGrow={1} flexShrink={1}>{Meter(percent, 100, 20, color)}</Box>
        <Box width={5} flexShrink={0} justifyContent="flex-end"><Text tabular weight="bold" color={color}>{percent > 100 ? '>100%' : `${Math.round(percent)}%`}</Text></Box>
      </Box>
    )

    const shown = await read($, only)
    const before = await read($, past)
    const clock = await $.clock.now()
    const ago = (at: number) => {
      const minutes = Math.max(0, Math.round((clock - at) / 60_000))
      return minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.round(minutes / 60)}h ago` : `${Math.round(minutes / 1440)}d ago`
    }
    // the logs trail a running session, so its own count can be ahead of them
    const tile = (kind: 'job' | 'search', name: string, here: number, all: number, color: string) => (
      <Box key={name} flexDirection="column" flexGrow={1} flexShrink={1} width="50%" backgroundColor={shown === kind ? C.raised : C.surface}>
        <Button key={`only-${kind}`} label={`Show ${name.toLowerCase()}`} plain onPress={async () => {
          await update($, only, was => (was === kind ? '' : kind))
          void measure($)
        }}>
          <Box key={`only-${kind}-face`} flexDirection="column" width="100%" {...inset} hover={{ backgroundColor: C.strong }}>
            <Box justifyContent="space-between" gap={1}>
              <Text color={C.text} wrap="truncate-end">{name}</Text>
              <Text color={color} weight="bold" tabular>{Math.max(here, all)}</Text>
            </Box>
            <Text size="caption" color={C.faint} wrap="truncate-end">{shown === kind ? 'Close the list' : `30 days. ${here} this session`}</Text>
          </Box>
        </Button>
      </Box>
    )
    const history = (kind: 'job' | 'search') => {
      // the same thing asked again is one row, dated by the latest
      const times = new Map<string, number>()
      for (const one of before[kind]) times.set(one.name + one.detail, (times.get(one.name + one.detail) ?? 0) + 1)
      const rows = before[kind].filter((one, i, all) => all.findIndex(o => o.name === one.name && o.detail === one.detail) === i)
      const live = list.filter(a => isRunning(a) && a.kind === (kind === 'job' ? 'agent' : 'recall'))
      return (
        <Box flexDirection="column">
          {live.map(row)}
          {rows.map((one, i) => (
            <Box key={`past-${i}`} flexDirection="column" width="100%">
              {Rule()}
              <Button key={`past-${kind}-${i}`} label={one.detail || one.name} plain onPress={async () => {
                if (kind === 'job') {
                  await $.prompt.fill({ text: `Use the ${one.name} agent again. ${one.detail}. `, mode: 'append' })
                  return
                }
                await update($, tab, () => 'recall' as const)
                void find($, one.detail)
              }}>
                <Box key={`past-${i}-face`} width="100%" gap={1} paddingX={1.5} paddingY={isTerminal ? 0 : 0.45} hover={{ backgroundColor: C.raised }}>
                  <Text color={kind === 'job' ? C.amber : C.steel}>■</Text>
                  <Box flexGrow={1} flexShrink={1}>
                    <Text wrap="end" color={C.muted}>{kind === 'job' && <Text color={C.text} weight="semibold">{one.name} </Text>}{one.detail}</Text>
                  </Box>
                  <Box flexShrink={0}><Text color={C.faint} tabular>{(times.get(one.name + one.detail) ?? 1) > 1 ? `x${times.get(one.name + one.detail)}, ` : ''}{ago(one.at)}</Text></Box>
                </Box>
              </Button>
            </Box>
          ))}
          {rows.length + live.length === 0 && (
            <Box flexDirection="column">
              {Rule()}
              <Box {...inset}>
                <Text color={C.muted}>{kind === 'job' ? 'None in this project yet. Ask Claude to use scout to find something.' : 'None in this project yet. Ask Claude where something is, or search in the Recall tab.'}</Text>
              </Box>
            </Box>
          )}
        </Box>
      )
    }

    const did = await read($, work)
    const step = await offer($)
    const nextCard = () => step && (
      <Box flexDirection="column" width="100%" backgroundColor={C.raised}>
        <Box flexDirection="column" gap={isTerminal ? 0 : 0.2} {...inset}>
          <Text size="caption" color={C.faint}>Next</Text>
          <Text color={C.text} weight="semibold">{step.say}</Text>
        </Box>
        <Box width="100%">
          {Chip('next', step.label, () => take($, step, job), true)}
          {Chip('skip', 'Skip', () => update($, skipped, () => step.id))}
        </Box>
        {Rule()}
      </Box>
    )
    const changedList = () => did.changed.length > 0 && (
      <Box flexDirection="column" width="100%">
        {Rule()}
        <Box width="100%" justifyContent="space-between" gap={1} {...inset}>
          <Text color={C.text} weight="semibold">Files changed</Text>
          <Text size="caption" color={C.faint}>Press to add to prompt</Text>
        </Box>
        {did.changed.slice(0, 6).map(path => {
          const isUntested = did.untested.includes(path)
          return (
            <Button key={`file-${path}`} label={`Add ${path} to the prompt`} plain onPress={async () => { await $.prompt.fill({ text: `${path} `, mode: 'append' }) }}>
              <Box key={`file-${path}-face`} width="100%" gap={1} justifyContent="space-between" paddingX={1.5} paddingY={isTerminal ? 0 : 0.45} hover={{ backgroundColor: C.strong }}>
                <Box flexGrow={1} flexShrink={1}><Text wrap="truncate-start" color={C.muted}>{path}</Text></Box>
                <Box flexShrink={0}><Text size="caption" color={isUntested ? C.amber : did.tests === 'failed' ? C.danger : C.steel}>{isUntested ? 'not tested' : did.tests === 'failed' ? 'tests failed' : 'tested'}</Text></Box>
              </Box>
            </Button>
          )
        })}
        {did.changed.length > 6 && <Box {...inset}><Text size="caption" color={C.faint}>and {did.changed.length - 6} more</Text></Box>}
      </Box>
    )

    const liveView = () => (
      <Box flexDirection="column">
        {nextCard()}
        {kept >= 500
          ? title(`${k(kept)} tokens kept out.`, 'Subagents read them, so this chat keeps its room for your work.', C.amber)
          : here.cost > 0
            ? title(`${usd(here.cost)} this session.`, gained >= 0.005 ? `Handing work off saved ${usd(gained)} so far.` : 'Updates after every reply, at list prices.', C.amber)
            : has
            ? title(`${headline(s)}.`, `By sending work to cheaper models. Last ${s.days} days, estimated.`, s.saved < 0 ? C.danger : C.amber)
            : title('Ready.', 'Hand Claude a task and the gains show up here.')}
        {kept >= 500 && room.tokens > 0 && (
          <Box flexDirection="column">
            {Rule()}
            <Box flexDirection="column" gap={isTerminal ? 0 : 0.4} {...inset}>
              <Text color={C.muted}>How full Claude's context is</Text>
              {gauge('With handoffs', full, C.amber)}
              {gauge('Without (est.)', without, C.faint)}
            </Box>
          </Box>
        )}
        {Rule()}
        <Box {...grid}>
          {tile('job', 'Jobs handed off', counts['#agent'] ?? 0, s?.jobs ?? 0, C.amber)}
          {tile('search', 'Recall searches', counts['#recall'] ?? 0, s?.searches ?? 0, C.steel)}
        </Box>
        {shown === '' && changedList()}
        {shown === '' && searching()}
        {shown !== '' ? history(shown) : list.length === 0 ? (
          <Box flexDirection="column">
            {Rule()}
            <Box {...inset}><Text color={C.muted}>Nothing yet this session. Send a prompt and watch it here.</Text></Box>
          </Box>
        ) : (
          list.slice(-14).reverse().map(row)
        )}
      </Box>
    )

    const waiting = await read($, packed)
    const hit = (one: Hit) => {
      const spot = `${one.path}:${one.line}`
      const held = waiting.find(p => p.spot === spot)
      const color = KINDS.find(k => k.kind === one.kind)?.color ?? C.text
      return (
        <Box key={`${one.path}:${one.line}`} flexDirection="column" width="100%">
        {Rule()}
        <Box width="100%" alignItems="stretch">
          <Box width={isTerminal ? 1 : 0.3} flexShrink={0} backgroundColor={color} />
          <Box flexDirection="column" flexGrow={1} flexShrink={1} paddingX={1.2} paddingY={isTerminal ? 0 : 0.7} gap={isTerminal ? 0 : 0.2}>
            <Box justifyContent="space-between" gap={1}>
              <Text wrap="truncate-start" color={color}>{one.path}:{one.line}</Text>
              <Text color={color} size="caption">■ {one.kind}</Text>
            </Box>
            <Text weight="semibold" wrap="truncate-end" color={C.text}>{one.heading || one.path}</Text>
            {one.snippet !== '' && <Text size="caption" color={C.muted} maxLines={2}>{one.snippet}</Text>}
            <Box>
              {Chip(`use-${one.path}:${one.line}`, held ? `Added, ${k(held.text.length / 4)} tokens` : 'Add to prompt', () => pack($, spot), held !== undefined)}
            </Box>
          </Box>
        </Box>
        </Box>
      )
    }

    const field = await read($, typed)
    const within = await read($, scope)
    const mine = await read($, recents)
    const label = (kind: string) => KINDS.find(one => one.kind === kind)?.name ?? 'Recent'
    const tint = (kind: string) => KINDS.find(one => one.kind === kind)?.color ?? C.faint

    /** One pressable line under the field. Arrow keys walk these and Enter presses. */
    const option = (key: string, text: string, face: JSX.Element, tail: JSX.Element | null, picked?: Suggestion) => (
      <Box key={key} flexDirection="column" width="100%">
        {Rule()}
        <Button key={`pick-${key}`} label={text} plain onPress={() => { void find($, text, picked) }}>
          <Box key={`${key}-face`} width="100%" gap={1} justifyContent="space-between" paddingX={1.5} paddingY={isTerminal ? 0 : 0.45} hover={{ backgroundColor: C.raised }}>
            <Box flexGrow={1} flexShrink={1}>{face}</Box>
            {tail}
          </Box>
        </Button>
      </Box>
    )
    const suggestion = (one: Suggestion, i: number) => {
      const want = field.text.trim()
      const from = one.text.toLowerCase().indexOf(want.toLowerCase())
      const isHit = from >= 0
      // what was typed stays plain and the part being offered is bold
      return option(`offer-${i}`, one.text, (
        <Text wrap="end" color={C.muted}>
          <Text weight="bold" color={C.text}>{isHit ? one.text.slice(0, from) : one.text}</Text>
          {isHit ? one.text.slice(from, from + want.length) : ''}
          <Text weight="bold" color={C.text}>{isHit ? one.text.slice(from + want.length) : ''}</Text>
          {one.path !== '' && one.path !== one.text && <Text color={C.faint}>  {one.path}</Text>}
        </Text>
      ), <Box flexShrink={0}><Text size="caption" color={tint(one.kind)}>{one.kind === 'recent' ? '↺' : '■'} {label(one.kind)}</Text></Box>, one)
    }
    const group = (name: string, words: string[], tail: JSX.Element | null) => words.length > 0 && (
      <Box key={name} flexDirection="column" width="100%">
        {Rule()}
        <Box width="100%" justifyContent="space-between" alignItems="center" paddingX={1.5} backgroundColor={C.surface}>
          <Box paddingY={isTerminal ? 0 : 0.35}><Text size="caption" color={C.faint}>{name}</Text></Box>
          {tail}
        </Box>
        {words.map((w, i) => option(`${name}-${i}`, w, <Text wrap="end" color={C.text}>{w}</Text>, null))}
      </Box>
    )
    const startView = () => {
      const times = new Map<string, number>()
      for (const one of before.search) if (one.detail && !mine.includes(one.detail)) times.set(one.detail, (times.get(one.detail) ?? 0) + 1)
      const often = [...times].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w)
      return (
        <Box flexDirection="column" width="100%">
          {group('Recent', mine, (
            <Button key="clear" label="Clear recent searches" plain onPress={() => keep($, [])}>
              <Box key="clear-face" paddingX={0.8} paddingY={isTerminal ? 0 : 0.2} hover={{ backgroundColor: C.strong }}><Text size="caption" color={C.muted}>Clear</Text></Box>
            </Button>
          ))}
          {group('Claude searched for', often, null)}
          {mine.length + often.length === 0 && group('Try', TRY, null)}
        </Box>
      )
    }

    const recallView = () => {
      const isTyping = field.isOpen && field.text.trim() !== ''
      const offers = isTyping ? suggest(field.text, within, mine) : []
      const isEmpty = field.isOpen ? field.text.trim() === '' : q.status === 'idle'
      // the field keeps what is typed until a search is done, so a redraw never overwrites a keystroke
      const value = q.status === 'busy' && field.text !== q.text ? field.text : q.text
      const narrow = async (kind: Scope) => {
        await update($, scope, () => kind)
        if (!field.isOpen && q.text) void find($, q.text)
      }
      return (
        <Box flexDirection="column" width="100%">
          <Box width="100%" backgroundColor={C.surface}>
            {Chip('scope-all', 'All', () => narrow(''), within === '')}
            {KINDS.map(one => {
              const n = q.hits.filter(h1 => h1.kind === one.kind).length
              return Chip(`scope-${one.kind}`, q.status === 'done' && !field.isOpen && n > 0 ? `${one.name} ${n}` : one.name, () => narrow(one.kind), within === one.kind)
            })}
          </Box>
          {Rule()}
          <Box alignItems="center" gap={1} {...inset}>
            <Text color={C.amber} weight="bold">❯</Text>
            <Box flexGrow={1}>
              <Input
                key="recall" placeholder={within === '' ? 'Search code, notes and sessions' : `Search ${label(within).toLowerCase()}`} submitLabel="Search" value={value}
                onInput={text => { void update($, typed, () => ({ text, isOpen: true })) }}
                onSubmit={text => { void find($, text) }}
              />
            </Box>
          </Box>
          {isTyping && offers.map(suggestion)}
          {isTyping && offers.length === 0 && <Box {...inset}><Text color={C.muted}>No match by name. Press Enter to search inside files.</Text></Box>}
          {isEmpty && startView()}
          {!field.isOpen && q.status === 'busy' && <Box {...inset}><Text color={C.muted}>Searching…</Text></Box>}
          {!field.isOpen && q.status === 'failed' && <Box {...inset}><Text color={C.danger}>Search did not run. Recall needs Python 3.</Text></Box>}
          {!field.isOpen && q.status === 'done' && q.hits.length === 0 && (
            <Box {...inset}><Text color={C.muted}>Nothing found{within === '' ? '' : ` in ${label(within).toLowerCase()}. Try All`}. Try other words.</Text></Box>
          )}
          {!field.isOpen && q.hits.length > 0 && <Box flexDirection="column" width="100%">{q.hits.map(hit)}</Box>}
        </Box>
      )
    }

    /** The way in to the agent that runs with no session open. */
    const agentCard = () => (
      <Box flexDirection="column" width="100%">
        {Rule()}
        <Box flexDirection="column" gap={isTerminal ? 0 : 0.4} {...inset}>
          <Text color={C.text} weight="semibold">Keep an agent running</Text>
          <Text color={C.muted}>A production error in Sentry becomes a pull request for you to review. It never merges or deploys.</Text>
        </Box>
        <Box width="100%" flexWrap="wrap" backgroundColor={C.surface}>
          {Chip('agent-setup', 'Set it up with Claude', async () => {
            await $.prompt.fill({ text: `Help me set up the persistent fix agent. Follow ${$.plugin.root}/persistent/sentry-agent/README.md one step at a time. Ask me before you deploy or create anything, and leave every secret for me to type. `, mode: 'append' })
          })}
          <Box paddingX={1.5} paddingY={isTerminal ? 0 : 0.5}><Link href={AGENT_GUIDE}><Text color={C.amber} weight="semibold">Setup guide ↗</Text></Link></Box>
        </Box>
      </Box>
    )

    const habit = await read($, usage)
    const usageView = () => {
      const a = habit.audit
      if (!a) return title(habit.status === 'failed' ? 'Usage did not load.' : 'Reading your history.', habit.status === 'failed' ? 'It needs Python 3. Press Refresh to try again.' : 'Counts only. This can take several seconds the first time.')
      const share = (n: number) => (a.prompts ? (100 * n) / a.prompts : 0)
      const used = a.skills_installed ? (100 * a.skills_used_60d) / a.skills_installed : 0
      const days = Array.from({ length: 84 }, (_, i) => {
        const d = new Date(clock)
        d.setHours(12, 0, 0, 0)
        d.setDate(d.getDate() - 83 + i)
        return a.by_day[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] ?? 0
      })
      const busiest = Math.max(1, ...days)
      const shade = (n: number) => (n === 0 ? C.raised : ['#4a3517', '#7d5721', '#b57d2f', C.amber][Math.min(3, Math.floor((n / busiest) * 4))] ?? C.amber)
      const line = (name: string, value: string, percent: number | null, color: string) => (
        <Box key={name} flexDirection="column" width="100%">
          {Rule()}
          <Box flexDirection="column" gap={isTerminal ? 0 : 0.4} {...inset}>
            <Box width="100%" justifyContent="space-between" gap={1}>
              <Text color={C.text} wrap="end">{name}</Text>
              <Box flexShrink={0}><Text tabular weight="bold" color={color}>{value}</Text></Box>
            </Box>
            {percent !== null && Meter(percent, 100, 24, color)}
          </Box>
        </Box>
      )
      const tips = [
        share(a.model_effort_switches) > 2 && { say: 'Pick the model once per session. Switching drops the prompt cache.', ask: '' },
        !a.subagent_model && { say: 'Set CLAUDE_CODE_SUBAGENT_MODEL=sonnet so subagents stop inheriting the top model.', ask: 'Set CLAUDE_CODE_SUBAGENT_MODEL to sonnet in the env section of ~/.claude/settings.json. Back the file up and show me the change first. ' },
        used < 10 && { say: 'Turn off plugins you never use.', ask: 'List my installed plugins, how much each one adds to the context, and which I have not used in 60 days. Turn off only the ones I pick. ' },
        ...a.claude_md_kb.filter(m => m.kb > 8).map(m => ({ say: `Trim ${m.path.replace(/^.*\/(?=[^/]+\/[^/]+$)/, '')} (${m.kb.toFixed(1)} KB) toward 200 lines.`, ask: `Trim ${m.path} toward 200 lines. Keep every rule, cut repeats, and show me the diff before you save it. ` })),
      ].filter((t): t is { say: string; ask: string } => Boolean(t))
      return (
        <Box flexDirection="column" width="100%">
          {title(`${a.prompts.toLocaleString('en-US')} prompts.`, `${habit.status === 'busy' ? 'Counting again. ' : ''}From every project on this machine. Counts only, no prompt text.`, C.amber)}
          {Rule()}
          <Box flexDirection="column" gap={isTerminal ? 0 : 0.4} {...inset}>
            <Text size="caption" color={C.faint}>Last 84 days, a column a week</Text>
            <Box flexDirection="column" width="100%" gap={isTerminal ? 0 : 0.2}>
              {Array.from({ length: 7 }, (_, row) => (
                <Box key={`day-${row}`} width="100%" gap={isTerminal ? 1 : 0.4}>
                  {Array.from({ length: 12 }, (_, week) => {
                    const n = days[week * 7 + row] ?? 0
                    return isTerminal ? <Text key={`w-${week}`} color={shade(n)}>■</Text> : <Box key={`w-${week}`} flexGrow={1} height={0.6} backgroundColor={shade(n)} />
                  })}
                </Box>
              ))}
            </Box>
          </Box>
          {line('Median prompt length', `${a.median_len} characters`, null, C.text)}
          {line('Model or effort switches', `${share(a.model_effort_switches).toFixed(1)}%`, share(a.model_effort_switches), C.steel)}
          {line('Prompts with "make sure"', `${share(a.make_sure).toFixed(1)}%`, share(a.make_sure), C.amber)}
          {line('Prompts with "still" or "again"', `${share(a.still_again).toFixed(1)}%`, share(a.still_again), C.amber)}
          {line('Skills used in 60 days', `${a.skills_used_60d} of ${a.skills_installed}`, used, C.steel)}
          {Rule()}
          <Box flexDirection="column" gap={isTerminal ? 0 : 0.4} {...inset}>
            <Text color={C.text} weight="semibold">What to change</Text>
            {tips.length === 0 ? <Text color={C.muted}>Nothing. Your setup is lean.</Text> : tips.map((t, i) => (
              <Box key={`tip-${i}`} width="100%" gap={1} justifyContent="space-between" alignItems="center">
                <Box flexGrow={1} flexShrink={1}><Text color={C.muted}><Text color={C.amber}>■ </Text>{t.say}</Text></Box>
                {t.ask !== '' && <Box flexShrink={0}>{Chip(`fix-${i}`, 'Ask Claude', async () => { await $.prompt.fill({ text: t.ask, mode: 'append' }) })}</Box>}
              </Box>
            ))}
          </Box>
          {agentCard()}
        </Box>
      )
    }

    const face = now === 'about' && !isTerminal ? await picture($) : ''
    const aboutView = () => {
      const { Svg } = $.ui.resolve(e) as Pick<Elements['desktop'], 'Svg'>
      return (
        <Box flexDirection="column" width="100%">
          {face !== '' && <Box width="100%" justifyContent="center" backgroundColor={C.surface}><Svg source={face} width={160} height={160} alt="Amanuel in pixel art, wearing a dark puffer jacket" /></Box>}
          {title('Built by Amanuel.', 'Star this repo and share it with friends if you ship something cool.', C.amber)}
          <Box width="100%" flexWrap="wrap" backgroundColor={C.surface}>
            <Box paddingX={1.5} paddingY={isTerminal ? 0 : 0.5} backgroundColor={C.amber}><Link href={REPO}><Text color={C.ink} weight="semibold">Star on GitHub ↗</Text></Link></Box>
            <Button key="share" label="Copy share link" plain onPress={async press => {
              const took = await $.ui.copy({ text: REPO, surface: press.surface })
              $.ui.toast(took.isCopied ? 'Link copied' : `Copy this link. ${REPO}`)
            }}>
              <Box key="share-face" paddingX={1.5} paddingY={isTerminal ? 0 : 0.5} hover={{ backgroundColor: C.strong }}><Text weight="semibold" color={C.text}>Copy share link</Text></Box>
            </Button>
          </Box>
          {agentCard()}
          {Rule()}
          <Box {...inset}><Text size="caption" color={C.faint}>MIT licensed.</Text></Box>
        </Box>
      )
    }

    return (
      <Box mono flexDirection="column" width="100%" backgroundColor={C.bg}>
        <Box width="100%" flexWrap="wrap" backgroundColor={C.surface}>
          {Chip('tab-live', 'Live', () => update($, tab, () => 'live' as const), now === 'live', 1.1)}
          {Chip('tab-savings', 'Savings', () => update($, tab, () => 'savings' as const), now === 'savings', 1.1)}
          {Chip('tab-recall', 'Recall', () => { void learn($); return update($, tab, () => 'recall' as const) }, now === 'recall', 1.1)}
          {Chip('tab-usage', 'Usage', () => { void habits($); return update($, tab, () => 'usage' as const) }, now === 'usage', 1.1)}
          {Chip('tab-about', 'About', () => update($, tab, () => 'about' as const), now === 'about', 1.1)}
        </Box>
        {pulse($, e, '100%', (await read($, isWorking)) || list.some(isRunning))}
        <Box gap={1} {...inset}>
          <Box flexShrink={0}><Text color={C.faint}>Goal</Text></Box>
          <Text color={aim ? C.text : C.muted} maxLines={2}>{aim || 'Set by your next prompt.'}</Text>
        </Box>
        {Rule()}
        {now === 'live' ? liveView() : now === 'savings' ? sessionView() : now === 'usage' ? usageView() : now === 'about' ? aboutView() : recallView()}
        {Rule()}
        <Box width="100%" backgroundColor={C.surface}>
          {Chip('console', serving ? 'Show console' : 'Open full console', () => { void serve($) })}
          {now === 'savings' && Chip('refresh', 'Refresh', () => { void measure($) })}
          {now === 'usage' && Chip('recount', habit.status === 'busy' ? 'Counting' : 'Refresh', () => { void habits($, true) })}
        </Box>
      </Box>
    )
  })
}
