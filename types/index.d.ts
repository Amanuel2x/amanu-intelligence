export type Route = { name: string; saved: number; paid: number }
export type Savings = {
  saved: number
  pctOfSubagents: number
  pctOfTotal: number
  replies: number
  days: number
  routes: Route[]
}
export type Hit = { path: string; line: number; kind: string; heading: string }
export type Search = { text: string; status: 'idle' | 'busy' | 'done' | 'failed'; hits: Hit[] }

declare module 'claude-code' {
  interface PluginState {
    'amanu-intelligence': {
      savings: Shaped<Savings | null>
      search: Shaped<Search>
      isHidden: boolean
      isServing: boolean
    }
  }
}
