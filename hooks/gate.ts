// Makes Claude run skill-chooser, then the skills its level asks for, before it starts on a long, vague or risky request.
// Small and exact ones pass untouched.
import { chain, isRisky, type Chain } from './levels'

const CHOOSER = 'amanu-intelligence:skill-chooser'
/** Words the person typed that ask for work. A plain question has none. */
const TASK = /\b(?:build|create|make|add|implement|fix(?:ed)?|refactor|rewrite|redesign|debug|migrat\w+|deploy|design|plan|research|audit|integrate|write|draft|edit|produce|launch|automate|convert|replace|change|update|improve|optimi[sz]e|enhance|polish|clean|simplify|speed|set up|turn (?:this|it|that)|remove|move|include)\b/i
/** Words that leave the result open. */
const VAGUE = /\b(?:better|best|improve\w*|optimi[sz]e\w*|enhance|polish|clean(?:er)? ?up|revamp|overhaul|moderni[sz]e|simplify|faster|smarter|nicer|cool(?:er)?|crazy|messy|ugly|weird|awkward|unnatural|somehow|something|some ?kind|kind of|whatever|like \w+ but)\b/i
/** One question with no request after it. */
const ASKS = /^(?:what|why|how|where|who|when|which|is|are|does|do|did|should|would)\b[^?]*\??\s*$/i
/** Something exact to work from: a path, a file, code, a link, a number with a unit, a symbol, quoted text. */
const EXACT = /`[^`]+`|https?:|(?:^|\s)[\w.-]*\/[\w./-]+|\b[\w-]+\.(?:[cm]?[jt]sx?|py|go|rs|rb|php|java|kts?|swift|cs?|cpp|h|vue|svelte|sql|sh|css|html?|json|ya?ml|toml|md)\b|\b\w+\(\)|\b[a-z]+[A-Z]\w*|\b[a-z]+_\w+|\d+ ?(?:%|px|ms|s|kb|mb|x)\b|#\d+|"[^"]{3,}"/
const LONG = 45 // words
const SHORTEST = 6
/** Skills the Skill tool can load by name. The rest of the library is kept out of the listing to save tokens. */
export const LISTED = new Set(['plan', 'code-review', 'frontend-design-direction', 'security-review'])

/** What the person wrote themself, less code, logs and pasted text. */
const own = (text: string) => text
  .replace(/<(pasted_content|system-reminder)\b[\s\S]*?<\/\1[^>]*>/g, ' ')
  .replace(/```[\s\S]*?(?:```|$)/g, ' ')
  .replace(/^(?:>|\s+at |\s*File "|\S*Error:).*$/gm, ' ')
  .trim()

/** The level and skills a request needs, with why, or null. */
export function needs(text: string): (Chain & { why: 'long' | 'vague' | 'risky' }) | null {
  if (/^\s*[/<!#]/.test(text)) return null // a command or a notice, not a request
  const mine = own(text)
  const words = mine.split(/\s+/).filter(Boolean).length
  // ponytail: word lists, in English only. Ask Haiku if they misfire often.
  if (words < SHORTEST || !TASK.test(mine)) return null
  const why = isRisky(mine) && !ASKS.test(mine) ? 'risky' : words >= LONG ? 'long' : VAGUE.test(mine) && !EXACT.test(mine) && !ASKS.test(mine) ? 'vague' : null
  return why && { why, ...chain(mine, words, words >= LONG) }
}

/** Claude may read and ask before the plan. It may not change, run or hand off. */
const isFree = (tool: string) => /^(?:Skill|Read|Grep|Glob|ToolSearch|AskUserQuestion|EnterPlanMode)$|__recall$/.test(tool)
const SHIPS = /\bgit\b[^|;&\n]*\s(?:commit|push)\b|\bgh pr create\b/
/** The library skill a call loads, by name or by reading its file. Most are not listed, so Claude reads those. */
export const loads = (tool: string, input: Record<string, unknown>): string | null =>
  tool === 'Skill' ? String(input.skill ?? '').split(':').at(-1)!
    : tool === 'Read' ? /\/skills\/([\w-]+)\/SKILL\.md$/.exec(String(input.file_path ?? ''))?.[1] ?? null : null

export function gate() {
  const loaded = new Set<string>()
  let owed: string[] = []
  let review: string | null = null
  let stops = 0
  let shipStops = 0
  let home = ''
  const how = (name: string) => (name === 'skill-chooser' ? `Skill tool with "${CHOOSER}" and the request as args` : LISTED.has(name) ? `Skill tool with "amanu-intelligence:${name}"` : `Read ${home}/skills/${name}/SKILL.md`)

  return {
    /** What to tell Claude about a new prompt, or null. `root` is the plugin's folder. */
    prompt(text: string, root: string): string | null {
      const need = needs(text)
      if (need === null) return null
      home = root
      const all = ['skill-chooser', ...need.first]
      // a skill still in the chat is not loaded twice
      owed = all.filter(name => !loaded.has(name))
      review = need.review
      stops = shipStops = 0
      const kept = all.filter(name => loaded.has(name))
      return [
        `This request is ${need.why}, so it is level ${need.level} of 3${need.kind === 'other' ? '' : `, ${need.kind} work`}. You may raise the level, never lower it.`,
        owed.length > 0 && `Before anything else load these in order. ${owed.map((name, i) => `${i + 1}. ${how(name)}.`).join(' ')} Edits, commands and agents wait until they are loaded.`,
        kept.length > 0 && `Follow ${kept.join(' and ')} again from this chat.`,
        review && `When the work is done and before you commit, load ${review} and check the work with it. ${how(review)}.`,
      ].filter(Boolean).join(' ')
    },
    /** Why a call must wait, or null. It gives up after two stops, so a session that cannot load a skill is never stuck. */
    call(tool: string, input: Record<string, unknown>): string | null {
      const name = loads(tool, input)
      if (name) {
        owed = owed.filter(o => o !== name)
        if (review === name) review = null
      }
      if (owed.length > 0 && !isFree(tool) && stops < 2) {
        stops++
        return `[Amanu plan] Load ${owed.join(', then ')} first. ${owed.map(how).join('. ')}. Then run this again.`
      }
      if (review && !loaded.has(review) && tool === 'Bash' && SHIPS.test(String(input.command ?? '')) && shipStops < 2) {
        shipStops++
        return `[Amanu plan] This was level 3 work. Before it ships, load ${review} and check the work with it. ${how(review)}. Then run this again.`
      }
      return null
    },
    /** Notes a skill that loaded, so its text is in the chat. */
    ran(tool: string, input: Record<string, unknown>, isOk: boolean) {
      const name = loads(tool, input)
      if (isOk && name) loaded.add(name)
    },
    /** A skill's text may not survive a compaction. */
    compacted() { loaded.clear() },
    /** The turn is over. A review still owed waits for the commit, which often comes a prompt later. */
    done() { owed = [] },
  }
}
