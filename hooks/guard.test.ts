import { expect, test } from 'claude-code/testing'
import { memory, risks } from './guard'

// The commands here are text for the guard to read. None of them runs.
const ROOT = '/Users/a/app'
const HOME = '/Users/a'
type Seen = ReturnType<typeof memory>
const tries = (seen: Seen, command: string) => seen.command(command, ROOT, ROOT, HOME)
const runs = (seen: Seen, command: string, isOk = true) => seen.ran('Bash', { command }, '', isOk, ROOT, HOME)

test('a delete waits for a look at that folder, however often it is retried', () => {
  for (const command of ['rm -rf build', 'rm -r build', 'sudo rm -rf build', 'sudo -u bob rm -rf build', 'A=1 rm -rf ./build/', 'cd /Users/a/app && rm -rf build', "bash -c 'rm -rf build'", 'echo $(rm -rf build)', 'D=build; rm -rf "$D"', 'rm -rf build/* 2>/dev/null', 'find build -name x -delete', 'find build -exec rm {} \\;']) {
    const seen = memory()
    expect(tries(seen, command)).toContain('/Users/a/app/build,')
    expect(tries(seen, command)).toContain('have not looked')
    runs(seen, 'ls src')
    runs(seen, 'npm run build')
    expect(tries(seen, command)).toContain('have not looked')
    runs(seen, 'ls -la build')
    expect(tries(seen, command)).toBe(null)
  }
  const seen = memory()
  expect(tries(seen, 'ls build && rm -rf build')).toContain('have not looked') // Claude has not read that ls yet
  runs(seen, 'find . -maxdepth 2')
  expect(tries(seen, 'rm -rf build')).toBe(null)
  expect(tries(seen, 'rm -rf ../other')).toContain('/Users/a/other')
  expect(tries(memory(), "cat <<'EOF' | sh\nrm -rf build\nEOF")).toContain('have not looked')
})

test('the project, home and system folders are never deleted', () => {
  const seen = memory()
  runs(seen, 'ls . ~ / .git')
  for (const target of ['.', './*', '..', '.git', '~', '$HOME/', '/', '/etc']) expect(tries(seen, `rm -rf ${target}`)).toContain('always refused')
  expect(risks('rm -rf tmp-*', ROOT, ROOT, HOME)[0]?.isNever).toBe(false)
})

test('git commands that discard work wait for a git look since the last edit', () => {
  for (const command of ['git reset --hard', 'git checkout -- .', 'git clean -fd', 'git push --force', 'git -C . branch -D x', 'git stash clear']) {
    const seen = memory()
    expect(tries(seen, command)).toContain('git status')
    runs(seen, 'git status')
    expect(tries(seen, command)).toBe(null)
    seen.ran('Edit', { file_path: `${ROOT}/a.ts` }, '', true, ROOT, HOME)
    expect(tries(seen, command)).toContain('git status')
  }
})

test('dropping data waits for a read of that table', () => {
  const seen = memory()
  expect(tries(seen, 'psql -c "DROP TABLE users"')).toContain('users')
  runs(seen, 'psql -c "select count(*) from orders"')
  expect(tries(seen, 'psql -c "DROP TABLE users"')).toContain('users')
  runs(seen, 'psql -c "select count(*) from users"')
  expect(tries(seen, 'psql -c "DROP TABLE users"')).toBe(null)
})

test('ordinary commands run at once', () => {
  const seen = memory()
  for (const command of ['ls', 'npm test && git push', 'git commit -m "drop table and rm -rf notes"', 'rm -f a.txt', 'grep -r "rm -rf" .', 'git push --force-with-lease', "python3 - <<'EOF'\nx = 'rm -rf build'\nEOF", "cat > a.sh <<'EOF'\nrm -rf build\nEOF", 'find . -name x', 'npm run clean']) expect(tries(seen, command)).toBe(null)
  for (const command of ['ls | xargs rm -rf', 'ls | xargs -n 1 rm -r']) {
    expect(tries(seen, command)).toContain('cannot be read')
    expect(tries(seen, command)).toBe(null)
  }
})

test('a code edit waits for a search that reaches the file, a new file for any search', () => {
  const seen = memory()
  const edit = () => seen.file(`${ROOT}/src/cart.ts`, ROOT, true)
  const make = () => seen.file(`${ROOT}/src/new.ts`, ROOT, false)
  expect(edit()).toContain('cart')
  expect(make()).toContain('new.ts')
  seen.ran('mcp__amanu-intelligence__recall', { questions: ['login'] }, 'src/login.ts:3', true, ROOT, HOME)
  expect(edit()).toContain('cart')
  expect(make()).toBe(null)
  seen.ran('mcp__amanu-intelligence__recall', { questions: ['total'] }, 'src/cart.ts:3 [code] total', true, ROOT, HOME)
  expect(edit()).toBe(null)
  seen.newPrompt()
  expect(edit()).toBe(null)
  expect(make()).toContain('new.ts')
  seen.ran('Write', { file_path: `${ROOT}/src/new.ts` }, '', true, ROOT, HOME)
  expect(seen.file(`${ROOT}/src/new.ts`, ROOT, true)).toBe(null)
  for (const path of [`${ROOT}/README.md`, `${ROOT}/src/cart.test.ts`, '/Users/a/else/a.ts']) expect(memory().file(path, ROOT, true)).toBe(null)
})

test('the hook refuses, then lets the call through once Claude has looked', async ($, on) => {
  on('session.root', () => ({ value: ROOT }))
  on('session.cwd', () => ({ value: ROOT }))
  const ran: string[] = []
  on('tool.call', (_, e) => {
    ran.push(String((e as unknown as { command: string }).command))
    return { result: '', text: '' } as never
  })
  const bash = (command: string) => $.tool.call({ tool: 'Bash', command } as never)
  expect(JSON.stringify(await bash('rm -rf build'))).toContain('Amanu guard')
  expect(JSON.stringify(await bash('rm -rf build'))).toContain('Amanu guard')
  await bash('ls build')
  await bash('rm -rf build')
  expect(ran).toEqual(['ls build', 'rm -rf build'])
})

test('what Claude made itself may go, and only that', async ($, on) => {
  const disk = new Set(['/tmp', '/tmp/theirs'])
  on('session.root', () => ({ value: ROOT }))
  on('session.cwd', () => ({ value: ROOT }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('fs.exists', (_, e) => ({ value: disk.has(e.path) }))
  on('tool.call', (_, e) => {
    for (const m of String((e as unknown as { command: string }).command).matchAll(/mkdir -p (\S+)/g)) disk.add(m[1]!)
    return { result: '', text: '' } as never
  })
  const bash = async (command: string) => JSON.stringify(await $.tool.call({ tool: 'Bash', command } as never)).includes('Amanu guard')
  expect(await bash('mkdir -p /tmp/mine && touch /tmp/mine/a')).toBe(false)
  expect(await bash('rm -rf /tmp/mine')).toBe(false)
  expect(await bash('mkdir -p /tmp/theirs')).toBe(false) // it was there before
  expect(await bash('rm -rf /tmp/theirs')).toBe(true)
  expect(await bash('rm -rf /tmp/scratch && mkdir -p /tmp/scratch && ls')).toBe(false) // nothing there to lose
  disk.add('/tmp/later')
  expect(await bash('rm -rf /tmp/later')).toBe(true)
})
