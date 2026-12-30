// Stops a risky call until Claude has looked at what it touches. It checks what ran, never what Claude says about it.
import { collectExecutableBodies, commandBasename, findGitSubcommand, isDestructiveBash, isDestructiveGit, quoteAwareSegments, stripHeredocBodies } from './vendor/gateguard'

export const CODE = /\.(?:[cm]?[jt]sx?|py|go|rs|rb|php|java|kts?|swift|cs|cpp|cc|c|h|hpp|dart|vue|svelte|sql|sh|ipynb)$/i
const TEST = /(?:^|\/)(?:tests?|__tests__|spec)\/|[._-](?:test|spec)\.[^/]+$|(?:^|\/)test_[^/]+$/i
const COMMON = /^(?:index|main|page|route|layout|mod|__init__|types|utils|app)\.[^.]+$/i
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh'])
const LOOKS = new Set(['ls', 'eza', 'tree', 'find', 'fd', 'du', 'stat', 'file', 'cat', 'bat', 'head', 'tail', 'less', 'wc'])
const WHOLE = new Set(['find', 'fd', 'tree', 'du'])
const SEARCHES = new Set(['grep', 'rg', 'ag', 'fd', 'find'])
const PREFIX = new Set(['sudo', 'env', 'command', 'nohup', 'time', 'exec', 'npx', 'bunx', 'then', 'do', 'else', 'if', 'while', '!', '{', '('])
const DB = new Set(['psql', 'mysql', 'mariadb', 'sqlite3', 'duckdb', 'wrangler', 'clickhouse-client'])
const SQL = /\b(?:drop\s+(?:table|database|schema)|delete\s+from|truncate(?:\s+table)?)\s+(?:if\s+exists\s+)?["'`]?([\w.]+)/gi
/** A quoted heredoc that feeds a program or a file. Its body is text, not shell. */
const PROGRAM = /^([^\n]*\b(?:python3?|node|ruby|perl|cat|tee)\b[^\n|]*<<-?\s*(['"])(\w+)\2[^\n|]*)\n[\s\S]*?\n\s*\3[ \t]*$/gm

type Step = { base: string; words: string[]; cwd: string; isPiped: boolean }

/** An absolute path with `.` and `..` worked out. One it cannot place, such as `$X/a`, stays as written. */
export function place(path: string, cwd: string, home: string): string {
  const full = path.replace(/^~(?=\/|$)/, home)
  if (full.startsWith('$')) return full.replace(/\/+$/, '')
  const out: string[] = []
  for (const part of (full.startsWith('/') ? full : `${cwd}/${full}`).split('/')) {
    if (part === '..') out.pop()
    else if (part !== '' && part !== '.') out.push(part)
  }
  return `/${out.join('/')}`
}

/** Every simple command in a line, with the folder it runs in. */
export function steps(command: string, cwd: string, home: string, depth = 0): Step[] {
  const out: Step[] = []
  const vars: Record<string, string> = { HOME: home }
  const fill = (word: string) => word.replace(/\$(?:\{(\w+)\}|(\w+))/g, (all, a, b) => vars[a ?? b] ?? all)
  let here = cwd
  for (const body of collectExecutableBodies(stripHeredocBodies(command.replace(PROGRAM, '$1'))) as string[]) {
    for (const raw of quoteAwareSegments(body) as string[][]) {
      let words = raw.map(fill)
      let isPiped = false
      const set: [string, string][] = []
      for (;;) {
        const [first = ''] = words
        const given = /^(\w+)=(.*)$/.exec(first)
        const prefix = commandBasename(first)
        if (given) set.push([given[1]!, given[2]!])
        else if (prefix === 'xargs') isPiped = true
        else if (!PREFIX.has(prefix)) break
        words = words.slice(1)
        if (!given && words[0]?.startsWith('-')) {
          while (words[0]?.startsWith('-')) words = words.slice(1)
          const at = words.findIndex(w => commandBasename(w) === 'rm') // past a flag's value, as in sudo -u bob
          if (at > 0) words = words.slice(at)
        }
      }
      if (words.length === 0) {
        for (const [name, value] of set) if (!value.includes('$(') && !value.includes('`')) vars[name] = value
        continue
      }
      const base = commandBasename(words[0]!)
      if (base === 'cd') here = place(words[1] ?? '~', here, home)
      const at = words.indexOf('-c')
      if (SHELLS.has(base) && at > 0 && depth < 4) out.push(...steps(words[at + 1] ?? '', here, home, depth + 1))
      out.push({ base, words, cwd: here, isPiped })
    }
  }
  return out
}

/** The paths a command names, less its flags and redirects. */
const named = (words: string[]) => words.slice(1).filter((w, i, all) => !/^-|^\d*[<>&]/.test(w) && !/^\d*[<>]+$/.test(all[i - 1] ?? ''))

type Risk = { what: 'path' | 'git' | 'table' | 'unclear'; name: string; isNever?: boolean }

export function risks(command: string, cwd: string, root: string, home: string): Risk[] {
  const out: Risk[] = []
  const all = steps(command, cwd, home)
  for (const { base, words, cwd: here, isPiped } of all) {
    const isRm = base === 'rm' && words.some(w => w === '--recursive' || (/^-[a-z]*r/i.test(w) && !w.startsWith('--')))
    const isFind = base === 'find' && (words.includes('-delete') || words.some((w, i) => /^-(?:exec|execdir|ok)$/.test(w) && /^(?:rm|rmdir|unlink)$/.test(commandBasename(words[i + 1]))))
    if (isRm || isFind) {
      const until = words.findIndex((w, i) => i > 0 && /^[-(!]/.test(w))
      const paths = isRm ? named(words) : words.slice(1, until < 0 ? undefined : until)
      if (isPiped || (isRm && paths.length === 0)) out.push({ what: 'unclear', name: words.join(' ') })
      for (const path of isPiped ? [] : isFind && paths.length === 0 ? ['.'] : paths) {
        const isAll = /(?:^|\/)\.?\*$/.test(path)
        const name = place(path.replace(/(?:^|\/)[^/]*[*?[].*$/, '') || (path.startsWith('/') ? '/' : '.'), here, home)
        const isTop = !name.startsWith('$') && (/^\/[^/]*$/.test(name) || `${home}/`.startsWith(`${name}/`) || `${root}/`.startsWith(`${name}/`) || name === `${root}/.git`)
        out.push({ what: 'path', name, isNever: isRm && isTop && (isAll || !/[*?[]/.test(path)) })
      }
    }
    const sub = findGitSubcommand(words)
    const rest: string[] = sub?.rest ?? []
    if (sub && (isDestructiveGit(words) || (sub.command === 'branch' && rest.includes('-D')) || (sub.command === 'stash' && /^(?:drop|clear)$/.test(rest[0] ?? '')) || (sub.command === 'worktree' && rest[0] === 'remove' && rest.some(w => w === '-f' || w === '--force')))) {
      out.push({ what: 'git', name: `git ${sub.command}` })
    }
  }
  if (all.some(s => DB.has(s.base))) for (const [, name] of command.matchAll(SQL)) out.push({ what: 'table', name: name! })
  if (out.length === 0 && isDestructiveBash(command.replace(PROGRAM, '$1'))) out.push({ what: 'unclear', name: command })
  return out
}

/** What Claude has looked at in this session. */
export function memory() {
  const looked = new Set<string>()
  const whole = new Set<string>()
  const asked = new Set<string>()
  const made = new Set<string>()
  const queries: string[] = []
  /** Folders a call is about to make that were not there. */
  const coming = new Set<string>()
  let found: string[] = []
  let hasGit = false
  let hasSearched = false

  const hasSeen = (path: string) => looked.has(path) || [...whole].some(w => path === w || path.startsWith(`${w}/`))

  return {
    newPrompt() { hasSearched = false },

    /** The paths a command deletes that are not on disk before it runs, so it can only delete what it makes itself. Also notes the folders it is about to make. */
    async absent(command: string, cwd: string, root: string, home: string, exists: (path: string) => Promise<boolean>): Promise<Set<string>> {
      const isNew = async (path: string) => path.startsWith('/') && !(await exists(path).catch(() => true))
      const gone = new Set<string>()
      for (const r of risks(command, cwd, root, home)) if (r.what === 'path' && await isNew(r.name)) gone.add(r.name)
      for (const { base, words, cwd: here } of steps(command, cwd, home)) {
        if (base === 'mkdir') for (const p of named(words)) if (await isNew(place(p, here, home))) coming.add(place(p, here, home))
      }
      return gone
    },

    /** Why a command must wait, or null. */
    command(command: string, cwd: string, root: string, home: string, gone: Set<string> = new Set()): string | null {
      const all = risks(command, cwd, root, home)
      const never = all.find(r => r.isNever)
      if (never) return `This would delete ${never.name}, which holds the whole project, the home folder or the system. It is always refused. If the user wants it, they can run it themselves.`
      const need: string[] = []
      const paths = all.filter(r => r.what === 'path' && !hasSeen(r.name) && !gone.has(r.name)).map(r => r.name)
      if (paths.length > 0) need.push(`It deletes ${paths.join(', ')}, which you have not looked at. List it with ls or find in a separate call.`)
      if (!hasGit && all.some(r => r.what === 'git')) need.push('It can throw away work in git, and you have not checked what is there since your last edit. Run git status, git diff or git log in a separate call.')
      for (const { name } of all.filter(r => r.what === 'table')) {
        if (!queries.some(q => q.includes(name.toLowerCase()))) need.push(`It removes data from ${name}, which you have not read. Run a select on it in a separate call.`)
      }
      if (need.length === 0 && all.some(r => r.what === 'unclear') && !asked.has(command)) {
        asked.add(command)
        need.push('It is destructive, and what it removes cannot be read from the command. Say what it removes and how to undo it.')
      }
      return need.length === 0 ? null : `${need.join(' ')} Then check that it is what the user asked for, and run this again.`
    },

    /** Why a change to a file must wait, or null. */
    file(path: string, root: string, isThere: boolean): string | null {
      if (!path.startsWith(`${root}/`) || !CODE.test(path) || TEST.test(path.slice(root.length)) || made.has(path)) return null
      if (!isThere) return hasSearched ? null : `You have not searched the project since the user's last message. Before you create ${path.slice(root.length + 1)}, search with recall or grep for code that already does this. One search covers all the new files for this request.`
      const parts = path.split('/')
      const name = parts.slice(COMMON.test(parts.at(-1)!) ? -2 : -1).join('/')
      const stem = name.replace(/\.[^.]+$/, '')
      if (found.some(text => text.includes(name) || text.split('\n', 1)[0]!.includes(stem))) return null
      return `You have not searched for what uses ${name}. Search for ${stem}, or for the function you are changing, with recall or grep. Then run this edit again.`
    },

    /** Notes a call that ran. */
    ran(tool: string, input: Record<string, unknown>, output: string, isOk: boolean, cwd: string, home: string) {
      const path = input.file_path ?? input.notebook_path ?? input.path
      const search = () => {
        hasSearched = true
        found = [...found.slice(-199), `${JSON.stringify(input)}\n${output.slice(0, 20_000)}`]
      }
      if (/__recall$/.test(tool) || tool === 'Grep' || tool === 'Glob' || tool === 'Agent') search()
      if (tool === 'Read' && typeof path === 'string') looked.add(place(path, cwd, home))
      if (/^(?:Edit|MultiEdit|Write|NotebookEdit)$/.test(tool) && isOk) {
        hasGit = false
        if (tool === 'Write' && typeof path === 'string') made.add(path)
      }
      if (tool !== 'Bash') return
      const command = String(input.command ?? '')
      for (const { base, words, cwd: here } of steps(command, cwd, home)) {
        const sub = findGitSubcommand(words)
        if (SEARCHES.has(base) || sub?.command === 'grep' || words.some(w => w.endsWith('recall.py'))) search()
        if (sub && /^(?:status|diff|log|show)$/.test(sub.command) && isOk) hasGit = true
        // These fail on a folder that exists, so what they made is Claude's own
        const isNew = isOk && ((base === 'mkdir' && !words.some(w => /^-\w*p/.test(w))) || sub?.command === 'clone' || (sub?.command === 'worktree' && sub.rest[0] === 'add'))
        if (base === 'mkdir' && isOk) for (const p of named(words)) if (coming.delete(place(p, here, home))) { looked.add(place(p, here, home)); whole.add(place(p, here, home)) }
        if (LOOKS.has(base) || isNew) {
          const until = words.findIndex((w, i) => i > 0 && w.startsWith('-'))
          const paths = base === 'find' ? words.slice(1, until < 0 ? undefined : until) : named(words)
          for (const p of paths.length > 0 ? paths : ['.']) {
            const full = place(p.replace(/(?:^|\/)\*$/, '') || '.', here, home)
            looked.add(full)
            if (WHOLE.has(base) || (base === 'ls' && words.some(w => /^-\w*R/.test(w)))) whole.add(full)
          }
        }
        if (DB.has(base) && isOk && /\bselect\b|\\d|\.schema|\bdescribe\b/i.test(command)) queries.push(command.toLowerCase())
      }
    },
  }
}

type Memory = ReturnType<typeof memory>
type Call = { tool: string; input: Record<string, unknown>; root: string; cwd: string }

/** The home folder, from the project's path. */
const homeOf = (root: string) => /^\/(?:Users|home)\/[^/]+|^\/root(?=\/|$)/.exec(root)?.[0] ?? '/~'

/** The refusal for a call, or null. A guard that breaks must not wave a delete through, nor stop everything else. */
export async function refusal(seen: Memory, { tool, input, root, cwd }: Call, exists: (path: string) => Promise<boolean>): Promise<string | null> {
  const command = String(input.command ?? '')
  const path = input.file_path ?? input.notebook_path
  try {
    const gone = tool === 'Bash' && /\b(?:rm|find|mkdir)\b/.test(command) ? await seen.absent(command, cwd, root, homeOf(root), exists) : undefined
    const why = tool === 'Bash' ? seen.command(command, cwd, root, homeOf(root), gone)
      : /^(?:Edit|MultiEdit|Write|NotebookEdit)$/.test(tool) && typeof path === 'string' ? seen.file(path, root, tool !== 'Write' || await exists(path))
      : null
    return why === null ? null : `[Amanu guard] ${why}`
  } catch {
    return tool === 'Bash' && /\b(?:rm|reset|clean|push|drop|delete|truncate)\b/i.test(command) ? '[Amanu guard] The guard could not read this command, so it was not run. Ask the user to run it.' : null
  }
}

/** Notes a call that ran. */
export function note(seen: Memory, { tool, input, root, cwd }: Call, output: string, isOk: boolean): void {
  try {
    seen.ran(tool, input, output, isOk, cwd, homeOf(root))
  } catch { /* the next risky call is asked for a look again */ }
}
