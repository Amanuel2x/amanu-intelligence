// The bar above the prompt and the pane beside the chat. Versions of Claude Code
// without function hooks skip this file, and the rest of the plugin works the same.
import { atom, read, update } from 'claude-code'
import type { ElementTable, EngineInterface, Register } from 'claude-code'

import type { Act, Hit, Savings, Search, Tab } from '../types'

const PANE = 'amanu'
const PORT = '4747'
const REFRESH_MS = 5 * 60_000
// The console's palette, from console-src/src/components/afterglow/theme.css
const C = {
  bg: '#0c0c0c', surface: '#141414', raised: '#1c1c1c', line: '#262626', strong: '#3a3a3a',
  text: '#ededed', muted: '#a1a1a1', faint: '#848484',
  amber: '#f0a63a', ink: '#0c0c0c', steel: '#8aa4c8', danger: '#e5484d',
} as const
const OPEN = { id: PANE, title: 'Amanu', backgroundColor: C.bg } as const
const KINDS = [
  { name: 'Code', kind: 'code', color: C.steel },
  { name: 'Notes', kind: 'note', color: C.amber },
  { name: 'Sessions', kind: 'session', color: C.text },
] as const
const TRY = ['what did we decide', 'how to run the tests', 'known problems']
const LIMIT = 6
const IDLE: Search = { text: '', status: 'idle', hits: [] }

const savings = atom({ plugin: 'amanu-intelligence', key: 'savings' } as const, null, { shape: 'savings-1' })
const search = atom({ plugin: 'amanu-intelligence', key: 'search' } as const, IDLE, { shape: 'search-2' })
const tab = atom({ plugin: 'amanu-intelligence', key: 'tab' } as const, 'live' as Tab)
const NO_ACTS: Act[] = []
const NO_TALLY: Record<string, number> = {}
const acts = atom({ plugin: 'amanu-intelligence', key: 'acts' } as const, NO_ACTS, { shape: 'acts-2' })
const tally = atom({ plugin: 'amanu-intelligence', key: 'tally' } as const, NO_TALLY, { shape: 'tally-1' })
const openAct = atom({ plugin: 'amanu-intelligence', key: 'openAct' } as const, '')
const NO_CONTEXT = { tokens: 0, window: 0 }
const context = atom({ plugin: 'amanu-intelligence', key: 'context' } as const, NO_CONTEXT, { shape: 'context-1' })
const isHidden = atom({ plugin: 'amanu-intelligence', key: 'isHidden' } as const, false)
const isServing = atom({ plugin: 'amanu-intelligence', key: 'isServing' } as const, false)

const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`
const headline = (s: Savings) => (s.saved < 0 ? `${usd(-s.saved)} extra` : `${usd(s.saved)} saved`)

const short = (model: string) => model.replace(/^claude-/, '').replace(/-\d{8}$/, '').replace(/\[.*$/, '')
const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k` : String(Math.round(n)))
const clip = (text: unknown) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 160) : '')

/** What a tool call was, from its own input. Only a short label is kept, and only for this session. */
function describe(tool: string, input: Record<string, unknown>): Pick<Act, 'kind' | 'name' | 'detail'> {
  if (tool === 'Skill') return { kind: 'skill', name: clip(input.skill).replace(/^.*:/, ''), detail: clip(input.args) }
  if (tool === 'Grep' || tool === 'Glob') return { kind: 'grep', name: tool.toLowerCase(), detail: clip(input.pattern) }
  if (tool === 'Bash') {
    const command = clip(input.command)
    const asked = /recall\.py["']?\s+query\s+(?:["']([^"']+)["']|(.+))/.exec(command)
    if (asked) return { kind: 'recall', name: 'recall', detail: asked[1] ?? asked[2] ?? '' }
    if (/^(cd [^;&]+(&&|;)\s*)?(git grep|grep|rg)\b/.test(command)) return { kind: 'grep', name: 'grep', detail: command }
    return { kind: 'tool', name: 'bash', detail: clip(input.description) || command }
  }
  return { kind: 'tool', name: tool.replace(/^mcp__/, '').replace(/__/g, ' '), detail: clip(input.file_path ?? input.description ?? input.query) }
}

/** Adds a call to the live view. A failure here must never touch Claude's own work. */
async function note($: EngineInterface, id: string, tool: string, agentId: string | undefined, input: Record<string, unknown>, output: string) {
  try {
    const what = describe(tool, input)
    const owner = agentId === undefined ? undefined : (await read($, acts)).find(a => a.id === agentId)
    const model = owner?.model ?? short(await $.session.model())
    const at = await $.clock.now()
    const kept = owner ? output.length / 4 : 0 // four characters a token, as in scripts/bench.py
    await update($, tally, t => ({ ...t, '#kept': (t['#kept'] ?? 0) + kept, [model]: (t[model] ?? 0) + 1, [`#${what.kind}`]: (t[`#${what.kind}`] ?? 0) + 1 }))
    await update($, acts, now => {
      const list = owner ? now.map(a => (a.id === owner.id ? { ...a, count: a.count + 1, kept: a.kept + kept } : a)) : now
      if (owner && what.kind === 'tool') return list
      const last = list.at(-1)
      // a run of the same plain tool is one row
      if (last && what.kind === 'tool' && last.kind === 'tool' && last.name === what.name) {
        return [...list.slice(0, -1), { ...last, detail: what.detail, count: last.count + 1 }]
      }
      return [...list, { id, ...what, model, count: 1, kept: 0, at, seconds: 0 }].slice(-60)
    })
  } catch {
    // the live view misses a row
  }
}

async function measure($: EngineInterface): Promise<void> {
  try {
    const root = await $.session.root()
    const ran = await $.process.run(['python3', `${$.plugin.root}/scripts/savings.py`, '--json', '--project', root])
    if (ran.exitCode !== 0) return
    const d = JSON.parse(ran.stdout)
    const next: Savings = {
      saved: d.saved_usd,
      pctOfSubagents: d.saved_pct_of_subagents,
      pctOfTotal: d.saved_pct_of_total,
      replies: d.subagent_replies,
      days: d.days,
      routes: Object.entries(d.by_route as Record<string, { paid: number; would: number }>)
        .map(([name, r]) => ({ name, paid: r.paid, saved: r.would - r.paid }))
        .sort((a, b) => b.saved - a.saved)
        .slice(0, 5),
    }
    await update($, savings, () => next)
  } catch {
    // no Python or no logs: the bar and pane say there is nothing to show
  }
}

async function find($: EngineInterface, text: string): Promise<void> {
  const asked = text.trim()
  if (!asked) {
    await update($, search, () => IDLE)
    return
  }
  await update($, search, () => ({ text: asked, status: 'busy' as const, hits: [] }))
  let done: Search = { text: asked, status: 'failed', hits: [] }
  try {
    const root = await $.session.root()
    // `--` keeps a search that starts with a dash from being read as an option
    const ran = await $.process.run([
      'python3', `${$.plugin.root}/amanu/recall.py`, 'query', '--json', '-k', String(LIMIT), '--root', root, '--', asked,
    ])
    if (ran.exitCode === 0) {
      const hits = (JSON.parse(ran.stdout) as Hit[]).map(hit => ({
        path: hit.path, line: hit.line, kind: hit.kind, heading: hit.heading ?? '', snippet: hit.snippet ?? '',
      }))
      done = { text: asked, status: 'done', hits }
    }
  } catch {
    // reported in the pane as a failed search
  }
  await update($, search, now => (now.text === asked ? done : now))
}

/** Runs the web console until the session ends. It opens the browser itself. */
async function serve($: EngineInterface): Promise<void> {
  if (await read($, isServing)) return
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

type Table = ElementTable

/** The console's repeated pieces, built from the drawing surface's own elements. */
function parts(Box: Table['Box'], Button: Table['Button'], Text: Table['Text'], isTerminal: boolean) {
  return {
    Logo: () => (
      <Box alignItems="center" gap={1} flexShrink={0}>
        <Text weight="bold" color={C.text}>amanu</Text>
        <Box width={1} height={1} backgroundColor={C.amber} />
      </Box>
    ),
    Rule: () => (isTerminal ? null : <Box width="100%" height={0.06} backgroundColor={C.line} />),
    Chip: (key: string, label: string, onPress: () => unknown, isOn = false) => (
      <Button key={key} label={label} plain onPress={async () => { await onPress() }}>
        <Box
          key={`${key}-face`} paddingX={1.5} paddingY={isTerminal ? 0 : 0.5}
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

export const register: Register = (on, options) => {
  let measuredAt = 0

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'amanu-console', description: 'Open the Amanu pane beside the chat' })
    await update($, isServing, () => false)
    measuredAt = await $.clock.now()
    void measure($)
    if (options.openPane !== false) void $.ui.open(OPEN)

    return next(e)
  })

  on('command.run', { command: 'amanu-console' }, async $ => {
    await update($, isHidden, () => false)
    await $.ui.open(OPEN)
    void measure($)

    return { text: 'Amanu pane opened.' }
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny === undefined && started.agentId !== undefined) {
      const act: Act = {
        id: started.agentId, kind: 'agent', name: e.subagentType.replace(/^.*:/, ''), detail: clip(e.description),
        model: short(started.model), count: 0, kept: 0, at: await $.clock.now(), seconds: null,
      }
      // a resumed agent keeps its one row
      await update($, acts, list => [...list.filter(a => a.id !== act.id), act].slice(-60))
      await update($, tally, t => ({ ...t, '#agent': (t['#agent'] ?? 0) + 1 }))
    }

    return started
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    // a call that was refused did no work
    if (e.tool !== 'Agent' && ran.deny === undefined) void note($, e.tool_use_id, e.tool, e.agentId, e as unknown as Record<string, unknown>, ran.text ?? '')

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const now = await $.clock.now()
    if (e.agentId !== undefined) {
      const report = e.answer.length / 4 // this part did reach the chat that asked
      await update($, acts, list => list.map(a => (a.id === e.agentId ? { ...a, seconds: Math.round((now - a.at) / 1000), kept: a.kept - report } : a)))
      await update($, tally, t => ({ ...t, '#kept': (t['#kept'] ?? 0) - report }))
    } else {
      const { context: c } = await $.session.usage()
      await update($, context, () => ({ tokens: c.tokens ?? 0, window: c.window }))
    }
    if (e.agentId === undefined && now - measuredAt > REFRESH_MS) {
      measuredAt = now
      void measure($)
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (options.band === false || e.props.hasSurvey || (await read($, isHidden))) return next(e)
    const s = await read($, savings)
    const { Box, Button, Text } = $.ui.resolve(e)
    const { Logo, Chip, Meter } = parts(Box, Button, Text, e.surface === 'terminal')
    const has = s !== null && s.replies > 0
    const busy = (await read($, acts)).filter(a => a.kind === 'agent' && a.seconds === null)
    const lead = busy.at(-1)
    const kept = (await read($, tally))['#kept'] ?? 0
    const facts = [kept >= 500 ? `${k(kept)} tokens kept out of this chat` : '', has ? `${headline(s)} in ${s.days} days (est.)` : ''].filter(Boolean)

    return (
      <Box
        mono width="100%" justifyContent="space-between" alignItems="stretch" gap={2} backgroundColor={C.bg}
        {...(e.surface === 'terminal' ? {} : { borderStyle: 'single', borderColor: C.line })}
      >
        <Box alignItems="center" gap={2} flexShrink={1} paddingX={1}>
          {Logo()}
          {lead ? (
            <Text wrap="end" color={C.muted}>
              <Text color={C.amber} weight="bold">{lead.name}</Text> on {lead.model} ❯ {lead.detail}{busy.length > 1 ? ` +${busy.length - 1} more` : ''}
            </Text>
          ) : (
            <Text wrap="end" color={C.muted}>
              <Text color={s && s.saved < 0 && kept < 500 ? C.danger : C.amber} weight="bold">{facts[0] ?? 'Ready.'}</Text>
              {facts[1] ? `  ${facts[1]}` : facts[0] ? '' : ' Watching this session.'}
            </Text>
          )}
        </Box>
        <Box flexShrink={0}>
          {Chip('open', 'Open', async () => { await $.ui.open(OPEN) }, true)}
          {Chip('hide', 'Hide', () => update($, isHidden, () => true))}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const { Logo, Chip, Meter, Rule } = parts(Box, Button, Text, isTerminal)
    const s = await read($, savings)
    const has = s !== null && s.replies > 0

    if (e.props.placement === 'widget') {
      return (
        <Box mono backgroundColor={C.bg} paddingX={1} gap={1}>
          {Logo()}
          {has && <Text color={C.amber} weight="bold">{headline(s)}</Text>}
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

    const cell = (name: string, value: string, meter: JSX.Element | null, color: string) => (
      <Box key={name} flexDirection="column" flexGrow={1} flexShrink={1} width="33%" gap={isTerminal ? 0 : 0.4} {...inset} backgroundColor={C.surface}>
        <Box justifyContent="space-between" gap={1}>
          <Text color={C.text} wrap="truncate-end">{name}</Text>
          <Text color={color} weight="bold" tabular>{value}</Text>
        </Box>
        {meter}
      </Box>
    )

    const most = Math.max(0.01, ...(s?.routes ?? []).map(r => Math.abs(r.saved)))
    const savingsView = has ? (
      <Box flexDirection="column">
        {title(`${headline(s)}.`, `By sending work to cheaper models. Last ${s.days} days.`, s.saved < 0 ? C.danger : C.amber)}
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
    const kept = counts['#kept'] ?? 0
    const room = await read($, context)
    const full = room.window > 0 ? (100 * room.tokens) / room.window : 0
    const without = room.window > 0 ? (100 * (room.tokens + kept)) / room.window : 0
    const COLOR = { agent: C.amber, recall: C.amber, skill: C.steel, grep: C.faint, tool: C.faint } as const

    const row = (a: Act) => {
      const color = COLOR[a.kind]
      const isOpen = opened === a.id
      const isRunning = a.seconds === null
      const tail = a.kind === 'agent' ? (a.kept >= 100 ? `${k(a.kept)} kept out` : isRunning ? 'working' : `${a.seconds}s`) : a.count > 1 ? `x${a.count}` : ''
      return (
        <Box key={a.id} flexDirection="column" width="100%">
          {Rule()}
          <Button key={`act-${a.id}`} label={`${a.name} ${a.detail}`} plain onPress={() => update($, openAct, () => (isOpen ? '' : a.id))}>
            <Box key={`face-${a.id}`} width="100%" gap={1} paddingX={1.5} paddingY={isTerminal ? 0 : 0.45} hover={{ backgroundColor: C.raised }}>
              <Text color={isRunning ? C.amber : color}>{isRunning ? '▶' : a.kind === 'agent' || a.kind === 'recall' ? '■' : '□'}</Text>
              <Box flexGrow={1} flexShrink={1}>
                <Text wrap="end" color={C.muted}><Text color={a.kind === 'tool' || a.kind === 'grep' ? C.muted : C.text} weight="semibold">{a.name}</Text>{a.kind === 'agent' ? <Text color={C.steel}> {a.model}</Text> : ''} {a.detail}</Text>
              </Box>
              <Box flexShrink={0}><Text color={isRunning || a.kept >= 100 ? C.amber : C.faint} tabular>{tail}</Text></Box>
            </Box>
          </Button>
          {isOpen && (
            <Box flexDirection="column" gap={isTerminal ? 0 : 0.4} {...inset} backgroundColor={C.surface}>
              {a.detail !== '' && <Text color={C.text}>{a.detail}</Text>}
              <Text color={C.muted}>
                Ran on <Text color={C.amber}>{a.model}</Text>{a.kind === 'agent' ? `, ${a.count} tool calls, ${isRunning ? 'still working' : `${a.seconds}s`}` : ''}
              </Text>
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

    const liveView = (
      <Box flexDirection="column">
        {kept >= 500
          ? title(`${k(kept)} tokens kept out.`, 'Subagents read them, so this chat keeps its room for your work.', C.amber)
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
          {cell('Jobs handed off', String(counts['#agent'] ?? 0), null, C.amber)}
          {cell('Recall searches', String(counts['#recall'] ?? 0), null, C.steel)}
        </Box>
        {list.length === 0 ? (
          <Box flexDirection="column">
            {Rule()}
            <Box {...inset}><Text color={C.muted}>Nothing yet this session. Send a prompt and watch it here.</Text></Box>
          </Box>
        ) : (
          list.slice(-14).reverse().map(row)
        )}
      </Box>
    )

    const hit = (one: Hit) => {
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
              {Chip(`use-${one.path}:${one.line}`, 'Add to prompt', async () => { await $.prompt.fill({ text: `${one.path}:${one.line} `, mode: 'append' }) })}
            </Box>
          </Box>
        </Box>
        </Box>
      )
    }

    const recallView = (
      <Box flexDirection="column">
        {title('Find it, skip re-reading.', '')}
        {Rule()}
        <Box flexDirection="column" width="100%">
          <Box alignItems="center" gap={1} {...inset}>
            <Text color={C.amber} weight="bold">❯</Text>
            <Box flexGrow={1}>
              <Input key="recall" placeholder="Notes, sessions, code" submitLabel="Search" value={q.text} onSubmit={text => { void find($, text) }} />
            </Box>
          </Box>
          {Rule()}
          <Box {...grid}>
            {KINDS.map(k => {
              const n = q.hits.filter(one => one.kind === k.kind).length
              return cell(k.name, q.status === 'done' ? String(n) : '', Meter(n, LIMIT, LIMIT, k.color), k.color)
            })}
          </Box>
        </Box>
        {q.status === 'busy' && <Box {...inset}><Text color={C.muted}>Searching…</Text></Box>}
        {q.status === 'failed' && <Box {...inset}><Text color={C.danger}>Search did not run. Recall needs Python 3.</Text></Box>}
        {q.status === 'done' && q.hits.length === 0 && <Box {...inset}><Text color={C.muted}>Nothing found. Try other words.</Text></Box>}
        {q.status === 'idle' && (
          <Box flexDirection="column">
            {TRY.map(words => (
              <Box key={words} flexDirection="column">
                {Rule()}
                <Button key={`try-${words}`} label={words} plain onPress={() => { void find($, words) }}>
                  <Box key={`row-${words}`} width="100%" {...inset} hover={{ backgroundColor: C.raised }}>
                    <Text color={C.text}><Text color={C.amber}>❯</Text> {words}</Text>
                  </Box>
                </Button>
              </Box>
            ))}
          </Box>
        )}
        {q.hits.length > 0 && <Box flexDirection="column">{q.hits.map(hit)}</Box>}
      </Box>
    )

    return (
      <Box mono flexDirection="column" width="100%" backgroundColor={C.bg}>
        <Box justifyContent="space-between" alignItems="stretch" width="100%" backgroundColor={C.surface}>
          <Box alignItems="center" paddingX={1.5}>{Logo()}</Box>
          <Box>
            {Chip('tab-live', 'Live', () => update($, tab, () => 'live' as const), now === 'live')}
            {Chip('tab-savings', 'Savings', () => update($, tab, () => 'savings' as const), now === 'savings')}
            {Chip('tab-recall', 'Recall', () => update($, tab, () => 'recall' as const), now === 'recall')}
          </Box>
        </Box>
        {Rule()}
        {now === 'live' ? liveView : now === 'savings' ? savingsView : recallView}
        {Rule()}
        <Box width="100%" backgroundColor={C.surface}>
          {Chip('console', serving ? `Running on port ${PORT}` : 'Open full console', () => { void serve($) })}
          {now === 'savings' && Chip('refresh', 'Refresh', () => { void measure($) })}
        </Box>
      </Box>
    )
  })
}
