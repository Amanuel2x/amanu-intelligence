// The bar above the prompt and the pane beside the chat. Versions of Claude Code
// without function hooks skip this file, and the rest of the plugin works the same.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Hit, Savings, Search } from '../types'

const PANE = 'amanu'
const PORT = '4747'
const REFRESH_MS = 5 * 60_000
const IDLE: Search = { text: '', status: 'idle', hits: [] }

const savings = atom({ plugin: 'amanu-intelligence', key: 'savings' } as const, null, { shape: 'savings-1' })
const search = atom({ plugin: 'amanu-intelligence', key: 'search' } as const, IDLE, { shape: 'search-1' })
const isHidden = atom({ plugin: 'amanu-intelligence', key: 'isHidden' } as const, false)
const isServing = atom({ plugin: 'amanu-intelligence', key: 'isServing' } as const, false)

const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`
const headline = (s: Savings) => (s.saved < 0 ? `${usd(-s.saved)} extra` : `${usd(s.saved)} saved`)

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
      'python3', `${$.plugin.root}/amanu/recall.py`, 'query', '--json', '-k', '6', '--root', root, '--', asked,
    ])
    if (ran.exitCode === 0) {
      const hits = (JSON.parse(ran.stdout) as Hit[]).map(hit => ({
        path: hit.path, line: hit.line, kind: hit.kind, heading: hit.heading ?? '',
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

export const register: Register = (on, options) => {
  let measuredAt = 0

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'amanu-console', description: 'Open the Amanu pane beside the chat' })
    await update($, isServing, () => false)
    measuredAt = await $.clock.now()
    void measure($)
    if (options.openPane !== false) void $.ui.open({ id: PANE, title: 'Amanu' })

    return next(e)
  })

  on('command.run', { command: 'amanu-console' }, async $ => {
    await update($, isHidden, () => false)
    await $.ui.open({ id: PANE, title: 'Amanu' })
    void measure($)

    return { text: 'Amanu pane opened.' }
  })

  on('turn.complete', async ($, e, next) => {
    const now = await $.clock.now()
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

    return (
      <Box justifyContent="space-between" alignItems="center" gap="sm">
        <Text wrap="truncate-end">
          <Text color="suggestion" bold>◆ amanu</Text>
          {s && s.replies > 0 ? (
            <Text>
              {'  '}<Text color={s.saved < 0 ? 'warning' : 'success'} bold>{headline(s)}</Text>
              <Text dimColor> with cheaper models, {s.days} days (est.)</Text>
            </Text>
          ) : (
            <Text dimColor>{'  '}route, recall, maintain</Text>
          )}
        </Text>
        <Box gap="sm">
          <Button key="open" label="Open" onPress={async () => { await $.ui.open({ id: PANE, title: 'Amanu' }) }} />
          <Button key="hide" label="Hide" onPress={() => update($, isHidden, () => true)} />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Text } = $.ui.resolve(e)
    const s = await read($, savings)

    if (e.props.placement === 'widget') {
      return <Text bold>◆ {s && s.replies > 0 ? headline(s) : 'amanu'}</Text>
    }

    const q = await read($, search)
    const serving = await read($, isServing)
    const most = Math.max(0.01, ...(s?.routes ?? []).map(r => Math.abs(r.saved)))

    return (
      <Box flexDirection="column" gap="md" padding="sm">
        <Box flexDirection="column">
          <Text dimColor>Routing to cheaper models</Text>
          {s && s.replies > 0 ? (
            <Box flexDirection="column" gap="sm">
              <Text size="title" bold color={s.saved < 0 ? 'warning' : 'success'}>{headline(s)}</Text>
              <Text>
                {s.pctOfSubagents.toFixed(0)}% off subagent work, {s.pctOfTotal.toFixed(0)}% off everything. Last {s.days} days.
              </Text>
              {s.routes.map(r => (
                <Box key={r.name} flexDirection="column">
                  <Box justifyContent="space-between" gap="sm">
                    <Text>{r.name.replace('->', '→')}</Text>
                    <Text tabular>{usd(r.saved)}</Text>
                  </Box>
                  <Box width="100%" height={e.surface === 'terminal' ? 1 : 0.3} backgroundColor={e.surface === 'terminal' ? 'userMessageBackground' : 'promptBorder'}>
                    <Box
                      width={`${Math.max(1, Math.round((100 * Math.abs(r.saved)) / most))}%`}
                      height={e.surface === 'terminal' ? 1 : 0.3}
                      backgroundColor={r.saved < 0 ? 'warning' : 'success'}
                    />
                  </Box>
                </Box>
              ))}
              <Text dimColor>Estimate at API list prices, assuming the main model would use the same tokens.</Text>
            </Box>
          ) : (
            <Text>No subagent work in this project yet. The number shows up after the first one.</Text>
          )}
        </Box>

        <Box flexDirection="column" gap="sm">
          <Text dimColor>Recall</Text>
          <Input key="recall" placeholder="Search notes, sessions and code" submitLabel="Search" value={q.text} onSubmit={text => { void find($, text) }} />
          {q.status === 'busy' && <Text dimColor>Searching…</Text>}
          {q.status === 'failed' && <Text color="error">Search did not run. Recall needs Python 3.</Text>}
          {q.status === 'done' && q.hits.length === 0 && <Text>Nothing found. Try other words.</Text>}
          {q.hits.map(hit => (
            <Box key={`${hit.path}:${hit.line}`} flexDirection="column">
              <Text bold wrap="truncate-end">{hit.heading || hit.path}</Text>
              <Text dimColor mono wrap="truncate-start">{hit.path}:{hit.line} · {hit.kind}</Text>
            </Box>
          ))}
        </Box>

        <Box gap="sm" alignItems="center">
          <Button key="console" label={serving ? `Running on port ${PORT}` : 'Open full console'} onPress={() => { void serve($) }} />
          <Button key="refresh" label="Refresh" onPress={() => { void measure($) }} />
        </Box>
      </Box>
    )
  })
}
