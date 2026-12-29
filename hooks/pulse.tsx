// The moving line on the bar and on every tab. It runs on the app's own frame clock,
// so it costs the plugin no redraws. Fast while Claude works, slow while it waits.
import type { ClientModule } from 'claude-code'

const TRAIL = ['#f0a63a', '#c98c34', '#9c6e2d', '#6d4f25', '#463620']
const REST = '#262626'

const Pulse: ClientModule<{ isBusy: boolean }, number> = ({ isBusy }, surface) => {
  const { Text } = surface.elements
  if (surface.state === undefined) {
    surface.setState(0)
    surface.every(80, () => { if (surface.isWindowFocused && !surface.isMotionReduced) surface.setState((surface.state ?? 0) + 1) })
  }
  const width = Math.max(1, surface.columns)
  if (surface.isMotionReduced) return <Text wrap="clip" color={isBusy ? TRAIL[0] : REST}>{'━'.repeat(width)}</Text>

  const tick = surface.state ?? 0
  const head = (isBusy ? tick : Math.floor(tick / 5)) % (width + TRAIL.length)
  const colors = Array.from({ length: width }, (_, i) => TRAIL[head - i] ?? REST)
  // neighbours of one colour share a Text
  const runs: { color: string; size: number }[] = []
  for (const color of colors) {
    const last = runs.at(-1)
    if (last?.color === color) last.size++
    else runs.push({ color, size: 1 })
  }

  return <Text wrap="clip">{runs.map((r, i) => <Text key={`run-${i}`} color={r.color}>{'━'.repeat(r.size)}</Text>)}</Text>
}

export default Pulse
