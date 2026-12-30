// How serious a request is, and the skills that belong together for it. gate.ts makes Claude load them in order.

export type Level = 1 | 2 | 3
export type Chain = { level: Level; kind: string; first: string[]; review: string | null }

/** Each kind of work: the skill that leads it, the one that supports it and the one that checks it. */
export const KINDS: Record<string, { match: RegExp; lead: string; support: string; review: string }> = {
  bug: { match: /\b(?:bugs?|(?:is|are|it'?s|still) broken|crash(?:es|ing)|still wrong|fails|failing|fix(?:ed)?|debug|not working|regression)\b/gi, lead: 'orch-fix-defect', support: 'verification-loop', review: 'code-review' },
  ui: { match: /\b(?:ui|design|redesign|pages?|screens?|buttons?|layout|theme|css|panel|sidebar|frontend|responsive|mobile|look(?:s|ing)?)\b/gi, lead: 'frontend-design-direction', support: 'design-system', review: 'browser-qa' },
  backend: { match: /\b(?:api|endpoints?|backend|server|routes?|webhooks?|queue|requests?)\b/gi, lead: 'api-design', support: 'backend-patterns', review: 'code-review' },
  data: { match: /\b(?:database|sql|postgres|tables?|schema|quer(?:y|ies)|columns?)\b/gi, lead: 'postgres-patterns', support: 'database-migrations', review: 'code-review' },
  refactor: { match: /\b(?:refactor|clean ?up|simplify|dead code|rename|restructure|duplicates?)\b/gi, lead: 'ponytail-review', support: 'codebase-onboarding', review: 'code-review' },
  ship: { match: /\b(?:deploy\w*|docker|containers?|ci|pipeline|hosting|production)\b/gi, lead: 'deployment-patterns', support: 'docker-patterns', review: 'production-audit' },
  video: { match: /\b(?:videos?|reels?|animat\w+|scenes?|voice ?over|sfx|render\w*|clips?)\b/gi, lead: 'video-editing', support: 'manim-video', review: 'verification-loop' },
  writing: { match: /\b(?:article|blog|readme|docs|copy|newsletter|essay|wording)\b/gi, lead: 'article-writing', support: 'brand-voice', review: 'verification-loop' },
  marketing: { match: /\b(?:marketing|campaign|seo|ads?|social|audience|launch)\b/gi, lead: 'marketing-campaign', support: 'seo', review: 'verification-loop' },
  research: { match: /\b(?:research|compare|competitors?|market|sources)\b/gi, lead: 'market-research', support: 'deep-research', review: 'council' },
  agents: { match: /\b(?:agents?|mcp|llm|prompts?|skills?|plugin|hooks?)\b/gi, lead: 'mcp-server-patterns', support: 'cost-aware-llm-pipeline', review: 'eval-harness' },
}
/** Work where a mistake costs someone money, data or access. */
const RISKY = /\b(?:auth\w*|log ?ins?|sign[- ]?(?:in|up)|passwords?|oauth|payments?|billing|stripe|secrets?|api keys?|permissions?|encrypt\w*|migrat(?:e|ion)s?|personal data)\b/i
/** Touching how a login page looks or reads is not a risk. */
const COSMETIC = /\b(?:colou?rs?|typos?|labels?|text|wording|icons?|padding|margins?|spacing|fonts?|align\w*|comments?)\b/i
const HUGE = 120 // words, across at least three kinds of work. A long description of one thing is still level 2.

/** The level only goes up with evidence: 1 for one open question, 2 for several parts, 3 for risk or a very big ask over several kinds of work. */
export function chain(text: string, words: number, isLong: boolean): Chain {
  const hits = Object.entries(KINDS).map(([kind, k]) => ({ kind, n: new Set((text.match(k.match) ?? []).map(w => w.toLowerCase())).size })).filter(h => h.n > 0).sort((a, b) => b.n - a.n)
  const level: Level = isRisky(text) || (words >= HUGE && hits.length >= 3) ? 3 : isLong ? 2 : 1
  const kind = hits[0]?.kind ?? 'other'
  const k = KINDS[kind]
  const review = isRisky(text) ? 'security-review' : k?.review ?? 'code-review'
  if (level === 3) return { level, kind, first: ['plan', ...(k ? [k.lead] : [])], review }
  return { level, kind, first: k ? (level === 2 ? [k.lead, k.support] : [k.lead]) : [], review: null }
}
export const isRisky = (text: string) => RISKY.test(text) && !COSMETIC.test(text)
