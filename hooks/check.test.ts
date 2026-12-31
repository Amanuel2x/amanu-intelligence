import { expect, test } from 'claude-code/testing'

import { above, asked, desk, fixerRefusal, isWhole, jot, outcome, question, request, verdict } from './check'
import { NO_WORK, next } from './next'

const ROOT = '/p'
const BASE = 'a'.repeat(40)
const DIFF = 'diff --git a/src/a.ts b/src/a.ts\n-one\n+two\n'
type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Kit = Parameters<Body>

/** Stands for git, the checker and the agent. Returns what each was asked. */
function world(on: Kit[1], answer: string | null, model = 'claude-haiku-5-5', name = 'src/a.ts') {
  const seen = { asked: [] as { model?: string; prompt: string }[], agents: [] as Record<string, unknown>[], kept: [] as string[] }
  const diff = DIFF.replaceAll('src/a.ts', name)
  on('session.root', () => ({ value: ROOT }))
  on('session.cwd', () => ({ value: ROOT }))
  on('session.model', () => ({ value: model }))
  on('clock.now', () => ({ value: 1000 }))
  on('fs.exists', () => ({ value: true }))
  on('fs.write', (_, e) => { seen.kept.push(e.path); return { value: undefined } as never })
  on('fs.read', () => ({ value: '[]' }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('process.run', (_, e) => {
    const line = JSON.stringify(e)
    const stdout = line.includes('"stash"') ? BASE : line.includes('"diff"') ? diff : ''
    return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } } as never
  })
  on('model.complete', (_, e) => {
    seen.asked.push(e as never)
    return { value: answer === null ? { isAnswered: false, reason: 'api-error', usage: null } : { isAnswered: true, text: answer, usage: null } } as never
  })
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  on('classic.Stop', () => ({}) as never)
  on('tool.call', (_, e) => {
    const call = e as unknown as Record<string, unknown>
    return { result: '', text: String(call.tool) } as never
  })
  // the kit gives a stand-in's agent no id, so here the hand-off always ends as one that did not run
  on('agent.spawn', (_, e) => { seen.agents.push(e as never); return { model: 'claude-sonnet-5-6' } })
  return seen
}

async function work($: Kit[0]) {
  await $.prompt.submit({ text: 'make one into two', wait: false, origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'Bash', command: 'ls src' } as never)
}
const stop = async ($: Kit[0], again = false) => ((await $.classic.Stop({ stop_hook_active: again } as never)) as { block?: string }).block ?? ''

const BAD = 'It misses the empty case.\n{"right": 12, "problem": "the empty list still fails"}'

test('an answer that is unclear never passes', () => {
  expect(verdict('fine\n{"right": 90, "problem": ""}', true).verdict).toBe('validated')
  expect(verdict('{"right": 90, "problem": ""}', false).verdict).toBe('inconclusive')
  expect(verdict('{"right": 60, "problem": "x"}', true).verdict).toBe('inconclusive')
  expect(verdict('{"right": 49, "problem": "x"}', false)).toEqual({ verdict: 'rejected', right: 49, problem: 'x' })
  expect(verdict('{"right": 90, "problem": ""}\nOn reflection\n{"right": 20, "problem": "x"}', true).verdict).toBe('rejected')
  for (const text of ['', 'looks good', '{"right": "yes"}', '{"right": 900}', '{"right": 9']) expect(verdict(text, true).verdict).toBe('inconclusive')
  expect(isWhole('a', 'b'.repeat(50_000))).toBe(false)
})

test('one step up, and nobody above the top', () => {
  expect([above('claude-haiku-5-5'), above('claude-sonnet-5-6'), above('claude-opus-5-6')]).toEqual(['sonnet', 'opus', null])
})

test('a short reply keeps the request before it, and the hand-off lists what was read', () => {
  const job = desk()
  asked(job, 'fix the cart total')
  asked(job, 'yes')
  expect(request(job)).toContain('fix the cart total')
  expect(request(job).endsWith('yes')).toBe(true)
  jot(job, 'Read', { file_path: '/p/src/a.ts', offset: 5 }, '', true, ROOT)
  jot(job, 'Read', { file_path: '/p/src/a.ts', offset: 5 }, '', true, ROOT)
  jot(job, 'Bash', { command: 'npm test' }, '2 failed', true, ROOT)
  expect(job.looked).toEqual(['read src/a.ts from line 5', 'ran npm test, failed'])
  expect(question('r', 'p', 'passed')).not.toContain('test run')
})

test('the bar offers the check, then the fix, and nothing after a pass', () => {
  const done = { ...NO_WORK, changed: ['a.ts'], untested: 0, tests: 'passed' as const }
  const says = (checked: Parameters<typeof next>[3], by: string | null = 'sonnet') => next(done as never, 0, false, checked, by)?.label ?? null
  expect(says(null)).toBe('Sonnet checks it')
  expect(says(null, null)).toBe('Review it')
  expect(says({ verdict: 'rejected', right: 9, problem: 'x', by: 'sonnet' })).toBe('Let Sonnet fix it')
  expect(says({ verdict: 'validated', right: 90, problem: '', by: 'sonnet' })).toBe(null)
})

test('nothing is checked unless the option is on', async ($, on) => {
  const seen = world(on, BAD)
  await work($)
  expect(await stop($)).toBe('')
  expect(seen.asked.length).toBe(0)
})

test('a rejected change goes to the stronger model once', { options: { check: true } }, async ($, on) => {
  const seen = world(on, BAD)
  await work($)
  const said = await stop($)
  expect(seen.asked[0]!.model).toBe('sonnet')
  expect(seen.asked[0]!.prompt).toContain('make one into two')
  expect(seen.agents.length).toBe(1)
  expect(seen.agents[0]!.model).toBe('sonnet')
  expect(String(seen.agents[0]!.prompt)).toContain('the empty list still fails')
  expect(seen.kept.some(p => p.endsWith('.amanu/patches/1000.patch'))).toBe(true)
  expect(said).toContain('the empty list still fails')
  expect(said).toContain('Do not call this done')
  expect(await stop($)).toBe('')
  expect(seen.asked.length).toBe(1)
})

test('a pass, a doubt or no answer sends nothing up', { options: { check: true } }, async ($, on) => {
  const seen = world(on, 'ok\n{"right": 60, "problem": "maybe"}')
  await work($)
  expect(await stop($, true)).toBe('') // Claude is already going on after a stop
  expect(seen.asked.length).toBe(0)
  expect(await stop($)).toBe('')
  expect(seen.asked.length).toBe(1)
  expect(seen.agents.length).toBe(0)
  expect(seen.kept.at(-1)).toContain('.amanu/checks.json')
})

test('the top model and a change with no code cost nothing', { options: { check: true } }, async ($, on) => {
  const seen = world(on, BAD, 'claude-opus-5-6')
  await work($)
  expect(await stop($)).toBe('')
  expect(seen.asked.length).toBe(0)
})

test('notes and docs are not checked', { options: { check: true } }, async ($, on) => {
  const seen = world(on, BAD, 'claude-haiku-5-5', 'README.md')
  await work($)
  expect(await stop($)).toBe('')
  expect(seen.asked.length).toBe(0)
})

test('the model that takes over cannot hide the change, and stops when its time is up', () => {
  const job = desk()
  job.fixers.set('f', 'working')
  const no = (command: string, id: string | undefined = 'f') => fixerRefusal(job, id, 'Bash', { command })
  for (const c of ['git stash -q && npm test; git stash pop', 'git -C /p stash', 'git --no-pager checkout -- a.ts', 'cd x && git restore .', 'git reset --hard', 'git commit -m x']) expect(no(c)).toContain('could lose it')
  for (const c of ['git diff', 'git show HEAD:src/reset.py', 'git log --merges', 'git diff -- src/checkout.ts', 'npm test']) expect(no(c)).toBeNull()
  expect(no('git stash', 'someone else')).toBeNull()
  expect(fixerRefusal(job, undefined, 'Bash', { command: 'git stash' })).toBeNull()
  job.fixers.set('f', 'over')
  expect(fixerRefusal(job, 'f', 'Read', {})).toContain('time is up')
})

test('a hand-off that was cut off is never told as one that did not run', () => {
  const said = outcome({ by: 'sonnet', problem: 'x' }, { state: 'late', report: '', kept: '.amanu/patches/1.patch' })
  expect(said).toContain('ran out of time')
  expect(said).toContain('.amanu/patches/1.patch')
  expect(said).not.toContain('did not run')
})
