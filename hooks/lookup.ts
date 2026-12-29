// Tells a search the project index can answer from one that needs grep itself.

export type Sought = {
  /** Words to ask the index for. Empty when grep is the right tool. */
  words: string
  /** It looks in a folder outside this project, which the index does not hold. */
  isElsewhere: boolean
}

const NOISE = new Set(['def', 'class', 'function', 'const', 'let', 'var', 'export', 'import', 'async', 'return', 'self', 'the', 'and', 'for'])
const SEARCH = /^\s*(?:cd\s+(\S+)\s*(?:&&|;)\s*)?(git grep|grep|rg)\s+([^\n;&]*?)(?:\s*2>\/dev\/null)?(?:\s*\|\s*(?:head|sort)\b[^|;&\n]*)*\s*$/

/** True for an absolute or home path that is not under root. */
const isOutside = (path: string, root: string) => /^["']?(~|\/)/.test(path) && !`${path.replace(/["']/g, '').replace(/\/?$/, '/')}`.startsWith(`${root}/`)
  && !(path.startsWith('~') && root.endsWith(path.replace(/^~/, '').replace(/\/$/, '')))

/** The plain words of a pattern, or none for a single word or a code name, which grep finds best. */
function plain(pattern: string): string {
  const words = pattern
    .replace(/\(\?[a-z:!=<]+\)?/gi, ' ') // flags and group marks
    .replace(/\\[a-zA-Z]|\{\d*,?\d*\}/g, ' ') // \b, \s, {0,20}
    .match(/[A-Za-z_][\w-]{2,}/g) ?? []
  const own = [...new Set(words.map(w => w.replace(/^[_-]+|[_-]+$/g, '')))].filter(w => w.length > 2 && !NOISE.has(w.toLowerCase()))
  const isName = (w: string) => /[_\d]|[a-z][A-Z]|^[A-Z]{2,}$/.test(w)
  return own.length < 2 || own.some(isName) ? '' : own.slice(0, 10).join(' ')
}

export function sought(tool: string, input: Record<string, unknown>, root: string): Sought | null {
  const none = { words: '', isElsewhere: false }
  if (tool === 'Grep' || tool === 'Glob') {
    const path = typeof input.path === 'string' ? input.path : ''
    if (path && isOutside(path, root)) return { words: '', isElsewhere: true }
    // a named file, a count or a file pattern is a precise question
    if (tool === 'Glob' || input.output_mode === 'count' || /\.\w+$/.test(path)) return none
    return { words: plain(String(input.pattern ?? '')), isElsewhere: false }
  }
  const command = tool === 'Bash' ? String(input.command ?? '') : ''
  if (!/(?:^|&&|;|\n)\s*(?:git grep|grep|rg|find)\s/.test(command)) return null
  const paths = command.replace(/(["'])(?:(?!\1).)*\1/g, q => (/^["'][~/]/.test(q) ? q : ' ')).match(/(?<=\s)["']?[~/][^\s"';|&)]*/g) ?? []
  const far = paths.filter(p => !p.startsWith('/dev/'))
  if (far.length > 0 && far.every(p => isOutside(p, root))) return { words: '', isElsewhere: true }
  // only a command that is one search and nothing else can be answered in its place
  const [, , how = '', rest = ''] = SEARCH.exec(command) ?? []
  const flags = rest.match(/(?<=^|\s)-{1,2}[\w-]+/g) ?? []
  const isWide = how !== 'grep' || flags.some(f => /^-[a-zA-Z]*[rR]|^--recursive/.test(f)) || rest.includes('*')
  if (!how || !isWide || flags.some(f => /^-[a-zA-Z]*[cLv]|^--(count|invert)/.test(f))) return none
  const bare = rest.replace(/(?<=^|\s)-{1,2}[\w-]+(?:=\S+)?/g, ' ').trim()
  return { words: plain(/^(["'])(.*?)\1/.exec(bare)?.[2] ?? bare.split(/\s+/)[0] ?? ''), isElsewhere: false }
}
