import { expect, test } from 'claude-code/testing'
import { gate, LISTED, needs } from './gate'


const VAGUE = 'make the settings page look better'
const ROOT = '/p'
const LOGIN = 'add a login page with a password reset email'
const skill = (name: string) => ({ skill: `amanu-intelligence:${name}` })
const file = (name: string) => ({ file_path: `/p/skills/${name}/SKILL.md` })
type Gate = ReturnType<typeof gate>
const load = (plan: Gate, name: string) => { const [tool, input] = LISTED.has(name) || name === 'skill-chooser' ? ['Skill', skill(name)] : ['Read', file(name)]; plan.call(tool, input); plan.ran(tool, input, true) }

test('long and vague requests need a plan, exact and small ones do not', () => {
  expect(needs(VAGUE)?.why).toBe('vague')
  expect(needs('optimize the whole thing so it runs smarter')?.why).toBe('vague')
  expect(needs(`add a chart ${'with a line for the total '.repeat(9)}`)?.why).toBe('long')
  for (const text of ['yes', 'fix it', 'Looks good, merge it and update the plugin', 'thumbnail pls', '/plan make everything better somehow please', 'make src/app.ts load faster than it does', 'make `render()` faster on the first call', 'just make it lighter, the shape was good before', 'what would make this plugin better for us?', 'why is it still slow on the first load']) expect(needs(text)).toBe(null)
  // a pasted log or block of code is not the person's own words
  expect(needs(`fix this error please, it is new\n\`\`\`\n${'make it better somehow '.repeat(40)}\n\`\`\``)).toBe(null)
})

test('the level goes up with the request and picks the skills that belong together', () => {
  expect(needs(VAGUE)).toEqual({ why: 'vague', level: 1, kind: 'ui', first: ['frontend-design-direction'], review: null })
  expect(needs(`make the page layout and the buttons match ${'and keep every line of it in order '.repeat(6)}`)).toEqual({ why: 'long', level: 2, kind: 'ui', first: ['frontend-design-direction', 'design-system'], review: null })
  const risky = needs(LOGIN)
  expect([risky?.level, risky?.first[0], risky?.review]).toEqual([3, 'plan', 'security-review'])
  expect(needs('how does the login page work in here?')).toBe(null)
  expect(needs('change the login button color to dark blue')).toBe(null)
  const huge = 'with the total for each month in it '.repeat(16)
  expect(needs(`build a report ${huge}`)?.level).toBe(2) // one thing, described at length
  expect(needs(`build an api, a database and a dashboard page ${huge}`)?.level).toBe(3)
})

test('edits, commands and agents wait for every skill of the level, reading does not', () => {
  const plan = gate()
  expect(plan.prompt(VAGUE, ROOT)).toContain('level 1 of 3')
  for (const tool of ['Read', 'mcp__amanu-intelligence__recall', 'ToolSearch']) expect(plan.call(tool, {})).toBe(null)
  expect(plan.call('Edit', {})).toContain('skill-chooser, then frontend-design-direction')
  load(plan, 'skill-chooser')
  expect(plan.call('Agent', {})).toContain('Load frontend-design-direction')
  load(plan, 'frontend-design-direction')
  expect(plan.call('Edit', {})).toBe(null)
})

test('a skill that is not listed is read from the library', () => {
  const plan = gate()
  expect(plan.prompt('fix the broken thing somehow, it is all wrong', ROOT)).toContain('Read /p/skills/orch-fix-defect/SKILL.md')
  load(plan, 'skill-chooser')
  load(plan, 'orch-fix-defect')
  expect(plan.call('Edit', {})).toBe(null)
})

test('level 3 work waits for its review before it ships, even a prompt later', () => {
  const plan = gate()
  plan.prompt(LOGIN, ROOT)
  for (const name of ['skill-chooser', ...needs(LOGIN)!.first]) load(plan, name)
  expect(plan.call('Bash', { command: 'npm test' })).toBe(null)
  plan.done()
  expect(plan.prompt('commit it', ROOT)).toBe(null)
  expect(plan.call('Bash', { command: 'git add -A && git commit -m x' })).toContain('security-review')
  load(plan, 'security-review')
  expect(plan.call('Bash', { command: 'git commit -m x' })).toBe(null)
})

test('it never holds a session for good', () => {
  const plan = gate()
  plan.prompt(LOGIN, ROOT)
  plan.call('Bash', {})
  plan.call('Bash', {})
  expect(plan.call('Bash', {})).toBe(null)
  for (const _ of [1, 2]) expect(plan.call('Bash', { command: 'git push' })).toContain('security-review')
  expect(plan.call('Bash', { command: 'git push' })).toBe(null)
  const ended = gate()
  ended.prompt(VAGUE, ROOT)
  ended.done()
  expect(ended.call('Bash', {})).toBe(null)
})

test('a skill is loaded once, and again after a compaction', () => {
  const plan = gate()
  plan.prompt(VAGUE, ROOT)
  load(plan, 'skill-chooser')
  load(plan, 'frontend-design-direction')
  expect(plan.prompt(VAGUE, ROOT)).toContain('again from this chat')
  expect(plan.call('Edit', {})).toBe(null)
  plan.compacted()
  expect(plan.prompt(VAGUE, ROOT)).toContain('load these in order')
  expect(plan.call('Edit', {})).toContain('skill-chooser')
})
