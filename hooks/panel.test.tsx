import { asRecall, isElsewhere } from './lookup'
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

const AUDIT = {
  prompts: 1200, by_day: {}, median_len: 90, model_effort_switches: 60, make_sure: 120, still_again: 30,
  skills_installed: 300, skills_used_60d: 12, claude_md_kb: [{ path: '/a/b/CLAUDE.md', kb: 11 }], subagent_model: 'sonnet',
}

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
  on('session.id', () => ({ value: 's1' }) as never)
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', () => ({ value: { startedAt: 0, rateLimits: [], context: { tokens: 60_000, window: 200_000, percent: 30 }, cost: { usd: 5 } } }))
  on('tool.register', (_, e) => ({ value: { tool: `mcp__amanu-intelligence__${e.name}` } }) as never)
  const kept = new Map<string, unknown>()
  on('store.get', (_, e) => ({ value: kept.get(e.key) ?? last }) as never)
  on('store.set', (_, e) => { kept.set(e.key, e.value); return { value: undefined } as never })
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }) as never)
  on('prompt.fill', (_, e) => ({ isFilled: true, text: e.text, cursor: 0 }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }) as never)
  on('turn.step', async function* (_, e) {
    const usage = { input_tokens: 1e6, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: e.model }
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage } as never
  })
  on('tool.call', async (_, e) => { if (/slow/.test(JSON.stringify(e))) await held; return (/refuse/.test(JSON.stringify(e)) ? { deny: 'no' } : { result: {}, text: 'x'.repeat(80_000) }) })
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('turn.complete', () => ({ text: '' }))
  on('session.root', () => ({ value: '/project' }))
  on('session.cwd', () => ({ value: '/project' }))
  on('process.run', (_, e) => {
    ran.push([...e.argv])
    const out = e.argv.some(a => a.endsWith('savings.py')) ? log : e.argv.includes('--json') && e.argv.some(a => a.endsWith('audit.py')) ? AUDIT : e.argv.includes('titles') ? TITLES : e.argv.includes('blocks') ? [{ spot: 'amanu/recall.py:198', text: '--- amanu/recall.py:198-200\n198\tdef rrf(' }] : HITS
    return { value: { exitCode: out === null ? 1 : 0, stdout: e.argv.includes('--source') ? 'src/a.ts:4 [code] cap' : e.argv.includes('exact') ? '1 match in 1 file\nsrc/a.ts\n4: cap' : JSON.stringify(out), stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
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

test('with no figure yet the bar offers a next step and no false zero', async ($, on) => {
  engine(on, null)
  const site = { ...BAND, surface: 'desktop' } as const
  expect(await shows($, site, /Where did I leave off/)).toBe(true)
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
  expect(Boolean(await band.find({ type: 'Text', text: /saved|Goal|New session/ }))).toBe(false)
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
  const call = $.tool.call({ tool: 'Bash', command: 'npm test && grep -rn "slow one\\|two" src | head' })
  expect(await shows($, site, /slow one.*two/)).toBe(true)
  expect(await shows($, site, /^now$/)).toBe(true)
  expect(await shows($, { ...BAND, surface: 'desktop' }, /▶ grep/)).toBe(true)
  release()
  await call
  expect(await shows($, site, /^1 line$/)).toBe(true)
  expect(await shows($, { ...BAND, surface: 'desktop' }, /^Search$/)).toBe(true)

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

test('typing offers names with their category, and scopes narrow them', { options: { recallFirst: true } }, async ($, on) => {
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

test('every reply moves this session, priced at both models', async ($, on) => {
  engine(on, { ...LOG, prices: { 'opus-5-6': [4, 0.2, 20], 'haiku-5-5 long': [0.5, 0.05, 2.5] } })
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  const site = { ...PANE, surface: 'desktop' } as const
  expect(await shows($, site, /\$50\.00 saved/)).toBe(true)
  const step = async (model: string, agentId?: string) => {
    const stream = $.turn.step({ turnId: 't', index: 0, model, messageCount: 1, ...(agentId ? { agentId } : {}) } as never)
    for await (const _ of stream as never as AsyncIterable<unknown>) { /* drained */ }
  }
  await step('claude-opus-5-6')
  expect(await shows($, site, /^\$5\.00 this session/, 'tab-savings')).toBe(true)
  await step('claude-haiku-5-5', 'a1')
  // a million tokens in is $4.00 on Opus and $0.50 on Haiku past 100,000
  expect(await shows($, { ...PANE, surface: 'vscode' }, /^\$3\.50$/)).toBe(true)
  expect(await shows($, { ...BAND, surface: 'desktop' }, /\$3\.50 saved now/)).toBe(true)
})

test('a grep points Claude at recall, once', { options: { recallFirst: true } }, async ($, on) => {
  engine(on, LOG)
  const grep = async () => ((await $.tool.call({ tool: 'Bash', command: 'npm test && grep -rn cap src' })) as { context?: string[] }).context?.length ?? 0
  expect([await grep(), await grep(), await grep()]).toEqual([1, 0, 0])
  await $.tool.call({ tool: 'mcp__amanu-intelligence__recall', questions: ['where is the cap'] } as never)
  expect([await grep(), await grep()]).toEqual([1, 0])
  expect(await shows($, { ...PANE, surface: 'desktop' }, /^This session$/)).toBe(true)
})

test('an added section goes out with the prompt that names it, once', { options: { recallFirst: true } }, async ($, on) => {
  engine(on, LOG)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  const say = async (text: string) => ((await $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } } as never)) as { context?: string[] }).context ?? []
  const add = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    await ui.press({ key: 'tab-recall' })
    await ui.input({ key: 'recall', text: 'rank fusion', kind: 'submit' })
    await ui.unmount()
    await shows($, { ...PANE, surface: 'desktop' }, /recall\.py:198/)
    const again = await $.ui.mount({ ...PANE, surface: 'desktop' })
    await again.press({ key: 'use-amanu/recall.py:198' })
    await again.unmount()
  }
  await add()
  expect(await shows($, { ...PANE, surface: 'desktop' }, /Added, \d+ tokens/)).toBe(true)
  const sent = await say('amanu/recall.py:198 explain this')
  expect(sent.length).toBe(1)
  expect(sent[0]).toContain('def rrf(')
  expect((await say('amanu/recall.py:198 thanks')).length).toBe(0)
  await add()
  expect((await say('something else')).length).toBe(0) // its name was taken out of the box
  expect((await say('where is the cap enforced'))[0]).toContain('recall')
})

test('past sessions fill the counters and draw the two lines', async ($, on) => {
  const lookups = { recall: { n: 4, tokens: 2000 }, grep: { n: 2, tokens: 6000 }, read: { n: 0, tokens: 0 } }
  engine(on, {
    ...LOG, points: [[1000, 0, 0], [2000, 10, 16]], started: 1500, lookups,
    session: { paid: 1, would: 4, replies: 9, kept: 5000, jobs: 3, lookups },
  })
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
    expect(await shows($, { ...PANE, surface }, /This session/, 'tab-savings')).toBe(true)
    const ui = await $.ui.mount({ ...PANE, surface })
    const svg = await ui.find({ type: 'Svg' })
    expect(svg?.props).toMatchObject({ width: 340, height: 90 }) // unsized, it moves the scroll as it loads
    expect((svg?.props as { alt: string }).alt).toContain('$16.00 on the main model alone, $10.00 with work handed off')
    await ui.unmount()
  }
  expect(await shows($, { ...BAND, surface: 'desktop' }, /\$3\.00 saved now/)).toBe(true)
  expect(await shows($, { ...PANE, surface: 'vscode' }, /^500$/)).toBe(true)
})

test('Usage and About draw on every surface and lead to the agent setup', async ($, on) => {
  const ran: string[][] = []
  engine(on, LOG, ran)
  on('fs.read', () => ({ value: '<svg><rect x="1" y="2" width="3" height="1" fill="#abcdef"/></svg>' }) as never)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const site = { ...PANE, surface }
    await shows($, site, /never there/, 'tab-usage')
    expect(await shows($, site, /^1,200 prompts/)).toBe(true)
    expect(await shows($, site, /10\.0%/)).toBe(true)
    expect(await shows($, site, /Trim b\/CLAUDE\.md/)).toBe(true)
    expect(await shows($, site, /Built by Amanuel/, 'tab-about')).toBe(true)
    const ui = await $.ui.mount(site as never)
    const links = await ui.findAll({ type: 'Link' })
    expect(links.map(l => (l.props as { href: string }).href).some(h => h.endsWith('persistent/sentry-agent/README.md#setup'))).toBe(true)
    if (surface === 'desktop') expect(((await ui.find({ type: 'Svg' }))?.props as { source: string }).source).toContain('d="M1 2h3v1h-3z"')
    await ui.press({ key: 'agent-setup' })
    await ui.unmount()
  }
  expect(ran.filter(argv => argv.some(a => a.endsWith('audit.py'))).length).toBe(1) // one count, not one per visit
})

test('a grep becomes recall arguments, and only a lone search does', () => {
  expect(asRecall('Grep', { pattern: '-x|y', path: 'src', glob: '*.ts', '-i': true, '-C': 2, output_mode: 'content' }, '/p')).toEqual(['exact', '-i', '-C', '2', '--path=src', '--glob=*.ts', '--', '-x|y'])
  expect(asRecall('Grep', { pattern: 'x' }, '/p')).toEqual(['exact', '-l', '--', 'x'])
  expect(asRecall('Grep', { pattern: 'x', multiline: true }, '/p')).toBeNull()
  expect(asRecall('Bash', { command: 'cd a && rg x' }, '/p')).toEqual(['shell', '--cwd', '/p', '--', 'cd a && rg x'])
  expect(asRecall('Bash', { command: 'npm test | grep x' }, '/p')).toBeNull()
  expect(isElsewhere('Bash', { command: 'grep -rn "daily cap" /other/place' }, '/p')).toBe(true)
  expect(isElsewhere('Bash', { command: 'grep -rn "/api" src' }, '/p')).toBe(false)
})

test('a grep that is still sent gets the recall answer, and the same one again runs', { options: { recallFirst: true } }, async ($, on) => {
  engine(on, LOG)
  let ran = 0
  on('tool.run', async () => { ran++; return { result: 'x' } as never })
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  const grep = { tool: 'Grep', pattern: 'RUNS_PER_DAY', output_mode: 'content' } as never
  expect(JSON.stringify(await $.tool.run(grep))).toContain('in place of grep')
  expect(ran).toBe(0)
  await $.tool.run(grep)
  expect(ran).toBe(1)
  await $.tool.run({ tool: 'Bash', command: 'npm test && grep -rn x .' } as never)
  expect(ran).toBe(2)
})

test('the main chat is not offered Grep, and other agents keep it', { options: { recallFirst: true } }, async ($, on) => {
  engine(on, LOG)
  on('tool.offer', () => ({ isOffered: true }) as never)
  const offer = (more: object) => $.tool.offer({ tool: 'Grep', provider: { kind: 'engine' }, for: 'list', ...more } as never)
  expect(await offer({})).toMatchObject({ isOffered: false })
  expect(await offer({ agentId: 'a1', subagentType: 'Explore' })).toMatchObject({ isOffered: true })
})

test('recall answers even when its process fails to finish', async ($, on) => {
  on('process.run', () => { throw new Error('timed out') })
  on('session.root', () => ({ value: '/project' }))
  for (const input of [{ questions: ['where is x'] }, { exact: 'x' }]) {
    expect(JSON.stringify(await $.tool.run({ tool: 'mcp__amanu-intelligence__recall', ...input } as never))).toContain('grep in Bash')
  }
})

/** The engine without the events a test answers itself. */
const without = (on: Parameters<typeof engine>[0], ...mine: string[]) => ((event: string, ...rest: unknown[]) => { if (!mine.includes(event)) (on as (...a: unknown[]) => void)(event, ...rest) }) as typeof on

test('the bar and the pane offer a next step, and a press does it', async ($, on) => {
  engine(without(on, 'tool.call', 'prompt.submit', 'session.usage'), LOG)
  const sent: string[] = []
  let compacted = 0
  let percent = 10
  on('tool.call', (_, e) => ({ result: {}, text: /pytest/.test(JSON.stringify(e)) ? '2 failed' : 'ok' }) as never)
  on('prompt.submit', (_, e) => { sent.push(e.text); return { text: e.text } as never })
  on('session.compact', () => { compacted++; return { messages: [{ role: 'user', text: 'x', toolUses: [] }] } as never })
  on('session.usage', () => ({ value: { startedAt: 0, rateLimits: [], context: { tokens: percent * 2000, window: 200_000, percent }, cost: { usd: 1 } } }) as never)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  const band = { ...BAND, surface: 'desktop' } as const
  const pane = { ...PANE, surface: 'desktop' } as const
  const press = async (site: typeof band | typeof pane, key: string) => { const ui = await $.ui.mount(site as never); await ui.press({ key }); await ui.unmount() }

  // a write lands just after the act that made it
  const gone = async (site: typeof band | typeof pane, text: RegExp) => {
    for (let n = 0; n < 20; n++) {
      const ui = await $.ui.mount(site as never)
      const found = await ui.find({ type: 'Text', text })
      await ui.unmount()
      if (!found) return true
    }
    return false
  }
  await press(band, 'next')
  expect(sent.at(-1)).toContain('leave off')
  expect(await gone(band, /New session/)).toBe(true) // taken once, not offered again

  await $.tool.call({ tool: 'mcp__amanu-intelligence__recall', questions: ['login'] } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/project/src/cap.ts', old_string: 'a', new_string: 'b' } as never)
  expect(await gone(band, /1 file not tested/)).toBe(true) // the guard stopped it, nothing changed
  expect(await shows($, pane, /You have not searched for what uses cap\.ts/)).toBe(true)
  await $.tool.call({ tool: 'mcp__amanu-intelligence__recall', questions: ['cap.ts'] } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/project/src/cap.ts', old_string: 'a', new_string: 'b' } as never)
  for (const site of [band, pane]) expect(await shows($, site, /1 file not tested/)).toBe(true)
  expect(await shows($, pane, /^not tested$/)).toBe(true)
  await $.turn.start({ turnId: 't' } as never)
  expect(await gone(band, /not tested/)).toBe(true) // nothing is offered while Claude works
  await $.turn.complete({ answer: '', reason: 'answer' } as never)

  await $.tool.call({ tool: 'Bash', command: 'pytest -q' })
  await press(pane, 'next')
  expect(sent.at(-1)).toContain('last test run failed')

  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(await shows($, pane, /tests pass\./)).toBe(true)
  await press(pane, 'skip')
  expect(await gone(pane, /tests pass\./)).toBe(true)
  percent = 82
  await $.turn.complete({ answer: '', reason: 'answer' } as never)
  await press(band, 'next')
  expect(compacted).toBe(1)
})

test('nothing stays running after it ended', async ($, on) => {
  engine(on, LOG)
  let agents = [{ id: 'a1', status: 'running' }]
  on('agent.list', () => ({ value: agents }) as never)
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({ prompt: 'x', description: 'Find the cap', subagentType: 'scout' } as never)
  const band = { ...BAND, surface: 'desktop' } as const
  await $.turn.complete({ answer: '', reason: 'answer' } as never)
  expect(await shows($, band, /▶ scout/)).toBe(true) // in the background and still at it
  agents = [{ id: 'a1', status: 'killed' }]
  await $.turn.complete({ answer: '', reason: 'aborted' } as never)
  expect(await shows($, band, /▶ scout/)).toBe(false)
})

test('every button in the pane does something', async ($, on) => {
  const ran: string[][] = []
  engine(without(on, 'prompt.fill'), { ...LOG, recent: { job: [{ at: 1, name: 'scout', detail: 'Find the old cap' }], search: [] } }, ran)
  const filled: string[] = []
  on('prompt.fill', (_, e) => { filled.push(e.text); return { isFilled: true, text: e.text, cursor: 0 } as never })
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  const site = { ...PANE, surface: 'desktop' } as const
  await shows($, site, /never there/)
  const ui = await $.ui.mount(site)
  await ui.press({ key: 'only-job' })
  await ui.press({ key: 'past-job-0' })
  expect(filled.at(-1)).toContain('scout')
  await ui.press({ key: 'tab-usage' })
  await ui.unmount()
  expect(await shows($, site, /Trim b\/CLAUDE\.md/)).toBe(true)
  const usage = await $.ui.mount(site)
  await usage.press({ key: 'fix-1' })
  expect(filled.at(-1)?.length).toBeGreaterThan(40)
  await usage.unmount()
})

test('a vague request passes untouched unless the chooser option is on', async ($, on) => {
  engine(on, LOG)
  const sent = (await $.prompt.submit({ text: 'make the whole thing look better', wait: false, origin: { kind: 'composer' } } as never)) as { context?: string[] }
  expect(sent.context?.join(' ') ?? '').toBe('')
  expect(((await $.tool.call({ tool: 'Bash', command: 'ls' } as never)) as { deny?: string }).deny ?? '').toBe('')
})

test('a vague request holds edits until skill-chooser ran, and a notice does not', { options: { chooser: true } }, async ($, on) => {
  engine(on, LOG)
  const say = async (text: string, kind = 'composer') => ((await $.prompt.submit({ text, wait: false, origin: { kind } } as never)) as { context?: string[] }).context?.join(' ') ?? ''
  const run = async (tool: string, input: object) => ((await $.tool.call({ tool, ...input } as never)) as { deny?: string }).deny ?? ''
  expect(await say('make the whole thing look better', 'task-notification')).toBe('') // nobody typed it
  expect(await run('Bash', { command: 'ls' })).toBe('')
  expect(await say('make the whole thing look better')).toContain('skill-chooser')
  expect(await run('Bash', { command: 'ls' })).toContain('skill-chooser')
  expect(await run('Skill', { skill: 'amanu-intelligence:skill-chooser' })).toBe('')
  expect(await run('Bash', { command: 'ls' })).toContain('frontend-design-direction') // the level's own skill comes next
  expect(await run('Skill', { skill: 'amanu-intelligence:frontend-design-direction' })).toBe('')
  expect(await run('Bash', { command: 'ls' })).toBe('')
})

test('with recall off, which is the default, Grep stays and runs as written', async ($, on) => {
  engine(without(on, 'tool.register'), LOG)
  on('tool.offer', () => ({ isOffered: true }) as never)
  on('tool.run', () => ({ result: 'x' }) as never)
  const tools: string[] = []
  on('tool.register', (_, e) => { tools.push((e as unknown as { name: string }).name); return { value: undefined } as never })
  await $.session.start({ cwd: '/project', surface: 'desktop', isInteractive: true })
  expect(tools).toEqual([])
  expect(await $.tool.offer({ tool: 'Grep', provider: { kind: 'engine' }, for: 'list' } as never)).toMatchObject({ isOffered: true })
  expect(JSON.stringify(await $.tool.run({ tool: 'Grep', pattern: 'X', output_mode: 'content' } as never))).not.toContain('in place of grep')
})
