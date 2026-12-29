// Tells which searches recall can answer in place of grep. recall.py has the last word on whether it can.

/** A command that is one search, perhaps after a cd. recall.py reads its flags. */
const ONE_SEARCH = /^\s*(?:cd\s+\S+\s*(?:&&|;)\s*)?(?:git grep|grep|rg)\s/

/** True for a search whose every path is outside this project, which recall does not cover. */
export function isElsewhere(tool: string, input: Record<string, unknown>, root: string): boolean {
  const isOut = (path: string) => /^(~|\/)/.test(path) && !`${path}/`.startsWith(`${root}/`) && !(path.startsWith('~') && root.includes(path.slice(1).replace(/\/$/, '')))
  if (tool !== 'Bash') return typeof input.path === 'string' && isOut(input.path)
  const bare = String(input.command ?? '').replace(/((?:grep|rg)(?:\s+-\S+)*\s+)(["']).*?\2/g, '$1') // the pattern may start with a slash
    .replace(/(["'])(?![~/])(?:(?!\1).)*\1/g, ' ')
  const paths = (bare.match(/(?<=\s["']?)[~/][^\s"';|&)]*/g) ?? []).filter(p => !p.startsWith('/dev/'))
  return paths.length > 0 && paths.every(isOut)
}

/** recall.py's arguments for a grep, or null to run it as written. */
export function asRecall(tool: string, input: Record<string, unknown>, cwd: string): string[] | null {
  if (tool === 'Bash') {
    const command = String(input.command ?? '')
    return ONE_SEARCH.test(command) ? ['shell', '--cwd', cwd, '--', command] : null
  }
  if (tool !== 'Grep' || typeof input.pattern !== 'string' || input.multiline === true || Number(input.offset ?? 0) > 0) return null
  const around = Math.max(0, ...['-A', '-B', '-C', 'context'].map(flag => Number(input[flag] ?? 0) || 0))
  return [
    'exact',
    ...(input['-i'] === true ? ['-i'] : []),
    ...((input.output_mode ?? 'files_with_matches') === 'content' ? [] : ['-l']),
    ...(around > 0 ? ['-C', String(around)] : []),
    ...(typeof input.path === 'string' && input.path !== '' ? [`--path=${input.path}`] : []),
    ...(typeof input.glob === 'string' && input.glob !== '' ? [`--glob=${input.glob}`] : []),
    ...(typeof input.type === 'string' && input.type !== '' ? [`--type=${input.type}`] : []),
    '--', input.pattern,
  ]
}
