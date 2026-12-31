// Works out the one thing worth doing next, from what Claude ran. No model call.
import type { Checking, Work } from '../types'
import { CODE } from './guard'

export type Step = { id: string; say: string; label: string; prompt: string | null }

export const NO_WORK: Work = { changed: [], untested: [], tests: '' }
/** How full the context is, in percent, before compacting is offered. */
const FULL = 70

export const RUNS_TESTS = /(?:^|[;&|(]|\s)(?:(?:npm|pnpm|yarn|bun|deno|go|cargo|make|mvn|swift|dotnet|flutter)\s+(?:run\s+)?test\b|(?:python3?\s+-m\s+)?(?:pytest|unittest)\b|(?:npx\s+)?(?:vitest|jest|rspec|phpunit|playwright\s+test)\b|(?:python3?\s+|\.\/)\S*(?:bin\/test|run_?tests?\.py)\b|(?:bash|sh|zsh)\s+\S*test\S*\.sh|\.\/\S*test\S*\.sh|claude\s+plugin\s+test\b)/
export const FAILED = /\b[1-9]\d* (?:failed|failing|failures?)\b|^\s*[1-9]\d* fail\b|# fail [1-9]|^(?:--- )?FAIL(?:ED)?\b|test result: FAILED/m

/** The work so far, after one more call that ran. */
export function add(work: Work, tool: string, input: Record<string, unknown>, output: string, isOk: boolean, root: string): Work {
  const path = input.file_path ?? input.notebook_path
  if (/^(?:Edit|MultiEdit|Write|NotebookEdit)$/.test(tool)) {
    if (!isOk || typeof path !== 'string' || !path.startsWith(`${root}/`) || !CODE.test(path)) return work
    const name = path.slice(root.length + 1)
    const put = (list: string[]) => [name, ...list.filter(p => p !== name)].slice(0, 50)
    return { ...work, changed: put(work.changed), untested: put(work.untested) }
  }
  // words in quotes are a message or a pattern, not a command
  if (tool !== 'Bash' || input.run_in_background === true || !RUNS_TESTS.test(String(input.command ?? '').replace(/(["']).*?\1/gs, ''))) return work
  if (FAILED.test(output) || /Exit code [1-9]/.test(output.slice(0, 80))) return { ...work, tests: 'failed' }
  return isOk ? { ...work, untested: [], tests: 'passed' } : work // refused or stopped, so it says nothing
}

const files = (n: number) => `${n} file${n === 1 ? '' : 's'}`

/** The next step, most pressing first, or null when nothing needs one. */
export function next(work: Work, percent: number, isNew: boolean, checked: Checking = null, by: string | null = null): Step | null {
  const { changed, untested, tests } = work
  const who = by && by.charAt(0).toUpperCase() + by.slice(1)
  if (checked?.verdict === 'rejected' && who) return { id: `reject-${changed.join()}`, say: `${who} found a problem.`, label: `Let ${who} fix it`, prompt: null }
  if (tests === 'failed') return { id: `failed-${changed.length}`, say: 'The last tests failed.', label: 'Fix it', prompt: 'The last test run failed. Find the cause, fix it, and run the tests again.' }
  if (untested.length > 0) {
    return {
      id: `untested-${untested.join()}`, say: `${files(untested.length)} not tested.`, label: 'Test it',
      prompt: `Test the changes in ${untested.slice(0, 12).join(', ')}. Run the tests that cover them. If there are none, run the code itself. Fix what fails.`,
    }
  }
  if (percent >= FULL) return { id: `full-${Math.floor(percent / 10)}`, say: `Context ${Math.round(percent)}% full.`, label: 'Compact', prompt: null }
  if (checked?.verdict === 'validated') return null
  if (changed.length > 0 && who && !checked) return { id: `check-${changed.join()}`, say: `${files(changed.length)} changed, tests pass.`, label: `${who} checks it`, prompt: null }
  if (changed.length > 0) return { id: `passed-${changed.join()}`, say: `${files(changed.length)} changed, tests pass.`, label: 'Review it', prompt: 'Review the changes from this session for bugs. List what you find, worst first, before you change anything.' }
  if (isNew) return { id: 'new', say: 'New session.', label: 'Where did I leave off?', prompt: 'Where did I leave off in this project? Check the latest session notes, git status and recent commits. Tell me in a few lines what is done, what is not, and what you would do next. Do not change anything.' }
  return null
}
