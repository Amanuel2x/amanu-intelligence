import { expect, test } from 'claude-code/testing'
import type { Work } from '../types'
import { add, next, NO_WORK } from './next'

const edit = (work: Work, path = '/p/src/a.ts') => add(work, 'Edit', { file_path: path }, '', true, '/p')
const run = (work: Work, command: string, output = '', isOk = true) => add(work, 'Bash', { command }, output, isOk, '/p')
const says = (work: Work, percent = 0, isNew = false) => next(work, percent, isNew)?.label ?? null

test('the next step follows the work', () => {
  expect(says(NO_WORK)).toBe(null)
  expect(says(NO_WORK, 0, true)).toBe('Where did I leave off?')
  let work = edit(edit(NO_WORK))
  expect(work.changed).toEqual(['src/a.ts'])
  expect(says(work)).toBe('Test it')
  expect(next(work, 0, false)?.prompt).toContain('src/a.ts')
  work = run(work, 'npm test 2>&1 | tail', 'Tests: 2 failed, 3 passed')
  expect(says(work, 90)).toBe('Fix it')
  work = run(work, 'npm test', '0 failed, 5 passed')
  expect(says(work)).toBe('Review it')
  expect(says(work, 71)).toBe('Compact')
  expect(says(edit(work), 71)).toBe('Test it')
})

test('only a real test run counts, and only code in the project', () => {
  const work = edit(NO_WORK)
  for (const command of ['git commit -m "run npm test"', 'cat test.sh', 'cat bin/test', 'git diff tests/runtests.py', 'ls tests', 'echo "pytest"']) expect(run(work, command)).toBe(work)
  for (const command of ['npm run test', 'cd a && pytest -q', 'python3 -m unittest', 'bash test.sh', './scripts/test-all.sh', 'go test ./...', 'npx vitest run', 'python tests/runtests.py admin', 'python bin/test a.py']) expect(run(work, command).tests).toBe('passed')
  expect(run(work, 'pytest', 'Exit code 1\nboom', false).tests).toBe('failed')
  expect(run(work, 'pytest', 'The user does not want to run this', false)).toBe(work)
  expect(add(work, 'Bash', { command: 'pytest', run_in_background: true }, 'started', true, '/p')).toBe(work)
  for (const path of ['/p/README.md', '/other/a.ts']) expect(edit(NO_WORK, path)).toBe(NO_WORK)
})
