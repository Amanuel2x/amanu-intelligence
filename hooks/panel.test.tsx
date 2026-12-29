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

const TITLES = [
  ['code', 'amanu/recall.py', 198, 'rrf'], ['note', 'docs/cap.md', 3, 'Daily cap'], ['code', 'src/worker.js', 57, 'dailyLimit'],
  ['session', '.sessions/a.md', 1, 'Why the daily cap'],
]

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

function engine(on: Parameters<Body>[1], log: unknown, ran: string[][] = [], held?: Promise<void>, last?: unknown) {
  on('command.register', () => ({ value: { command: 'amanu-console' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1 }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', () => ({ value: { startedAt: 0, rateLimits: [], context: { tokens: 60_000, window: 200_000, percent: 30 } } }))
  on('tool.register', (_, e) => ({ value: { tool: `mcp__amanu-intelligence__${e.name}` } }) as never)
  const kept = new Map<string, unknown>()
  on('store.get', (_, e) => ({ value: kept.get(e.key) ?? last }) as never)
  on('store.set', (_, e) => { kept.set(e.key, e.value); return { value: undefined } as never })
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  on('turn.start', () => ({}) as never)
  on('tool.call', async (_, e) => { if (/slow/.test(JSON.stringify(e))) await held; return (/refuse/.test(JSON.stringify(e)) ? { deny: 'no' } : { result: {}, text: 'x'.repeat(80_000) }) })
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('turn.complete', () => ({ text: '' }))
  on('session.root', () => ({ value: '/project' }))
  on('process.run', (_, e) => {
    ran.push([...e.argv])
    const out = e.argv.some(a => a.endsWith('savings.py')) ? log : e.argv.includes('titles') ? TITLES : HITS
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

test('before anything is measured the bar shows the last figure, and never a false zero', async ($, on) => {
  engine(on, null, [], undefined, { saved: 7, pctOfSubagents: 1, pctOfTotal: 1, replies: 3, days: 30, routes: [] })
  expect(await shows($, { ...BAND, surface: 'desktop' }, /\$7\.00 saved/)).toBe(true)
})

test('with no figure yet the bar says it is counting', async ($, on) => {
  engine(on, null)
  const site = { ...BAND, surface: 'desktop' } as const
  expect(await shows($, site, /Adding up savings/)).toBe(true)
  expect(await shows($, site, /\$0\.00/)).toBe(false)
})

test('the two boxes count past sessions and open into what they counted', async ($, on) => {
  const ran: string[][] = []
  engine(on, { ...LOG, jobs: 42, searches: 17, recent: {
    job: [{ at: 1, name: 'scout', detail: 'Find the old cap' }], search: [{ at: 1, name: 'recall', detail: 'where is the cap' }],
  } }, ran)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  const site = { ...PANE, surface: 'desktop' } as const
  expect(await shows($, site, /^42$/)).toBe(true)
  const ui = await $.ui.mount(site)
  const sees = async (text: RegExp) => Boolean(await ui.find({ type: 'Text', text }))
  expect(await sees(/Find the old cap/)).toBe(false)
  await ui.press({ key: 'only-job' })
  expect(await sees(/Find the old cap/)).toBe(true)
  await ui.press({ key: 'only-search' })
  expect(await sees(/Find the old cap/)).toBe(false)
  await ui.press({ key: 'past-search-0' })
  expect(ran.some(argv => argv.at(-1) === 'where is the cap')).toBe(true)
  await ui.unmount()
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
  expect(Boolean(await band.find({ type: 'Text', text: /saved|Goal/ }))).toBe(false)
  await band.unmount()
})

test('the live view follows an agent and a recall search', async ($, on) => {
  engine(on, LOG)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({ prompt: 'x', description: 'Find the cap', subagentType: 'amanu-intelligence:scout' } as never)
  const site = { ...PANE, surface: 'desktop' } as const
  expect(await shows($, site, /scout/)).toBe(true)
  expect(await shows($, { ...BAND, surface: 'desktop' }, /scout on haiku-5-5|▶ scout/)).toBe(true)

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

test('a call shows while it is still running, and a refused one leaves no row', async ($, on) => {
  let release = () => {}
  const held = new Promise<void>(done => { release = done })
  engine(on, LOG, [], held)
  const site = { ...PANE, surface: 'desktop' } as const
  const call = $.tool.call({ tool: 'Bash', command: 'cd /a && grep -rn "slow one\\|two" src | head' })
  expect(await shows($, site, /slow one.*two/)).toBe(true)
  expect(await shows($, site, /^now$/)).toBe(true)
  expect(await shows($, { ...BAND, surface: 'desktop' }, /▶ grep/)).toBe(true)
  release()
  await call
  expect(await shows($, site, /^1 line$/)).toBe(true)
  expect(await shows($, { ...BAND, surface: 'desktop' }, /^Goal$/)).toBe(true)

  await $.tool.call({ tool: 'Read', file_path: '/refuse' } as never)
  expect(await shows($, site, /refuse/)).toBe(false)
})

test('the goal is the last real request, on every tab', async ($, on) => {
  engine(on, LOG)
  const say = (text: string, kind = 'composer') => $.prompt.submit({ text, wait: false, origin: { kind } } as never)
  await say('Fix the slow login page please')
  for (const key of ['tab-live', 'tab-savings', 'tab-recall']) {
    expect(await shows($, { ...PANE, surface: 'desktop' }, /^Fix the slow login page please$/, key)).toBe(true)
  }
  await say('yes')
  await say('A background job has now finished', 'task-notification')
  expect(await shows($, { ...BAND, surface: 'terminal' }, /slow login page/)).toBe(true)
  await say('/goal all tests pass')
  expect(await shows($, { ...BAND, surface: 'terminal' }, /all tests pass/)).toBe(true)
})

test('the line moves on every tab and rests under reduced motion', async ($, on) => {
  engine(on, LOG)
  for (const surface of ['terminal', 'desktop'] as const) for (const key of ['tab-live', 'tab-savings', 'tab-recall']) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key })
    await ui.resize({ columns: 20, rows: 1, in: 'pulse' } as never)
    const drawn = async () => JSON.stringify(await ui.find({ type: 'Text', text: /━/, in: 'pulse' } as never))
    const before = await drawn()
    await ui.advance(2_000)
    const after = await drawn()
    expect(before.includes('━')).toBe(true)
    expect(after === before).toBe(false)
    await ui.setMotionReduced(true)
    const still = await drawn()
    await ui.advance(2_000)
    expect(await drawn()).toBe(still)
    await ui.unmount()
  }
})

test('the recall tool passes each question as its own argument', async ($, on) => {
  const ran: string[][] = []
  engine(on, LOG, ran)
  await $.tool.run({ tool: 'mcp__amanu-intelligence__recall', questions: ['where is the cap', '--root /'] } as never)
  expect(ran.at(-1)?.slice(-3)).toEqual(['--', 'where is the cap', '--root /'])
})

test('typing offers names with their category, and scopes narrow them', async ($, on) => {
  const ran: string[][] = []
  engine(on, { ...LOG, recent: { job: [], search: [{ at: 1, name: 'recall', detail: 'where is the cap' }] } }, ran)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  await shows($, { ...PANE, surface: 'desktop' }, /never there/)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const sees = async (text: RegExp) => Boolean(await ui.find({ type: 'Text', text }))
  await ui.press({ key: 'tab-recall' })
  expect(await sees(/Claude searched for/)).toBe(true)
  const before = ran.length
  await ui.input({ key: 'recall', text: 'dai', kind: 'change' })
  expect(ran.length).toBe(before) // no process for a keystroke
  expect(await sees(/^ly cap$/)).toBe(true) // the offered part, on its own and bold
  expect(await sees(/■ Notes/)).toBe(true)
  expect(await sees(/dailyLimit/)).toBe(true)
  await ui.press({ key: 'scope-note' })
  expect(await sees(/dailyLimit/)).toBe(false)
  await ui.press({ key: 'pick-offer-0' })
  expect(ran.some(argv => argv.includes('--kind') && argv.includes('note') && argv.at(-1) === 'Daily cap')).toBe(true)
  await ui.unmount()

  expect(await shows($, { ...PANE, surface: 'desktop' }, /recall\.py:198/)).toBe(true)
  expect(await shows($, { ...PANE, surface: 'desktop' }, /docs\/cap\.md:3/)).toBe(true) // the picked one, though recall did not return it
  const again = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await again.input({ key: 'recall', text: '', kind: 'change' })
  expect(Boolean(await again.find({ type: 'Text', text: /^Daily cap$/ }))).toBe(true)
  await again.press({ key: 'clear' })
  expect(Boolean(await again.find({ type: 'Text', text: /^Recent$/ }))).toBe(false)
  await again.unmount()
})
