import { expect, test } from 'claude-code/testing'

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const PANE = {
  plugin: 'amanu-intelligence',
  component: 'Pane',
  requestId: 'amanu',
  props: {
    title: 'Amanu', isFocused: false, bodyColumns: 48, placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 }, view: {},
  },
} as const
const BAND = {
  plugin: 'amanu-intelligence',
  component: 'AbovePrompt',
  requestId: 'amanu-intelligence',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

const LOG = {
  days: 30, saved_usd: 50, saved_pct_of_subagents: 69, saved_pct_of_total: 41, subagent_replies: 324,
  by_route: { 'fable-5-2 -> sonnet-5-6': { paid: 13, would: 45 } },
}
const HITS = [{ path: 'amanu/recall.py', line: 198, kind: 'code', heading: 'rrf', snippet: '', score: 1, links: [] }]

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Kit = Parameters<Body>[0]

// The measuring runs on after session.start returns, so draw afresh until it lands
async function shows($: Kit, site: Parameters<Kit['ui']['mount']>[0], text: RegExp, press?: string) {
  for (let i = 0; i < 20; i++) {
    const ui = await $.ui.mount(site)
    if (press) await ui.press({ key: press })
    const found = await ui.find({ type: 'Text', text })
    await ui.unmount()
    if (found) return true
  }
  return false
}

function engine(on: Parameters<Body>[1], log: unknown, ran: string[][] = []) {
  on('command.register', () => ({ value: { command: 'amanu-console' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1 }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', () => ({ value: { startedAt: 0, rateLimits: [], context: { tokens: 60_000, window: 200_000, percent: 30 } } }))
  on('tool.call', () => ({ result: {}, text: 'x'.repeat(80_000) }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('turn.complete', () => ({ text: '' }))
  on('session.root', () => ({ value: '/project' }))
  on('process.run', (_, e) => {
    ran.push([...e.argv])
    const out = e.argv.some(a => a.endsWith('savings.py')) ? log : HITS
    return { value: { exitCode: out === null ? 1 : 0, stdout: JSON.stringify(out), stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
}

test('the bar and the pane show the saving on every surface', async ($, on) => {
  engine(on, LOG)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  for (const surface of SURFACES) {
    expect(await shows($, { ...BAND, surface }, /\$50\.00 saved/)).toBe(true)
    expect(await shows($, { ...PANE, surface }, /Subagents/, 'tab-savings')).toBe(true)
  }
})

test('a loss is called extra, not saved', async ($, on) => {
  engine(on, { ...LOG, saved_usd: -3 })
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  expect(await shows($, { ...BAND, surface: 'desktop' }, /\$3\.00 extra/)).toBe(true)
})

test('without Python the pane still draws', async ($, on) => {
  engine(on, null)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  expect(await shows($, { ...PANE, surface: 'desktop' }, /No subagent work/, 'tab-savings')).toBe(true)
})

test('a search passes its words as one argument and lists the hits', async ($, on) => {
  const ran: string[][] = []
  engine(on, LOG, ran)
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.press({ key: 'tab-recall' })
  await pane.input({ key: 'recall', text: '--root / ; rm' })
  expect(Boolean(await pane.find({ type: 'Text', text: /recall\.py:198/ }))).toBe(true)
  expect(ran.at(-1)?.slice(-2)).toEqual(['--', '--root / ; rm'])
  await pane.unmount()
})

test('Hide takes the bar away', async ($, on) => {
  engine(on, LOG)
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await band.press({ key: 'hide' })
  expect(Boolean(await band.find({ type: 'Text', text: /amanu/ }))).toBe(false)
  await band.unmount()
})

test('the live view follows an agent and a recall search', async ($, on) => {
  engine(on, LOG)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({ prompt: 'x', description: 'Find the cap', subagentType: 'amanu-intelligence:scout' } as never)
  const site = { ...PANE, surface: 'desktop' } as const
  expect(await shows($, site, /scout/)).toBe(true)
  expect(await shows($, { ...BAND, surface: 'desktop' }, /scout on haiku-5-5/)).toBe(true)

  await $.tool.call({ tool: 'Bash', command: 'python3 amanu/recall.py query "daily cap" --root .' })
  expect(await shows($, site, /daily cap/)).toBe(true)
  // the main chat read that itself, so nothing was kept out
  expect(await shows($, site, /kept out/)).toBe(false)

  await $.tool.call({ tool: 'Read', file_path: '/a', agentId: 'a1' } as never)
  expect(await shows($, site, /^20k tokens kept out/)).toBe(true)
  await $.turn.complete({ answer: 'y'.repeat(4_000), agentId: 'a1' } as never)
  expect(await shows($, site, /^19k tokens kept out/)).toBe(true)
  await $.turn.complete({ answer: '' } as never)
  expect(await shows($, site, /Without/)).toBe(true)
  expect(await shows($, site, /40%/)).toBe(true)
})
