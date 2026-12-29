// The two cost lines on the terminal, in braille, as wide as the pane.
import type { ClientModule } from 'claude-code'

type Props = { points: [number, number, number][]; before: string; after: string; start: number }
const DOTS = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]]

const Chart: ClientModule<Props> = ({ points, before, after, start }, surface) => {
  const { Box, Text } = surface.elements
  const columns = Math.max(4, surface.columns)
  const rows = 7
  const from = points[0]?.[0] ?? 0
  const span = Math.max(1, (points.at(-1)?.[0] ?? 1) - from)
  const top = Math.max(0.01, ...points.map(p => Math.max(p[1], p[2])))
  const cells = Array.from({ length: rows }, () => Array.from({ length: columns }, () => ({ dots: 0, color: '' })))
  const draw = (which: 1 | 2, color: string) => {
    let was = -1
    for (let x = 0; x < columns * 2; x++) {
      const at = from + (span * x) / (columns * 2 - 1)
      const i = Math.max(1, points.findIndex(p => p[0] >= at))
      const a = points[i - 1], b = points[i] ?? a
      if (!a || !b) return
      const value = a[which] + (b[which] - a[which]) * (b[0] === a[0] ? 1 : (at - a[0]) / (b[0] - a[0]))
      const y = Math.round((1 - value / top) * (rows * 4 - 1))
      // joins a steep step so the line has no holes
      for (let dot = Math.min(y, was < 0 ? y : was); dot <= Math.max(y, was < 0 ? y : was); dot++) {
        const cell = cells[Math.floor(dot / 4)]?.[Math.floor(x / 2)]
        if (cell) { cell.dots |= DOTS[dot % 4]?.[x % 2] ?? 0; cell.color = color }
      }
      was = y
    }
  }
  draw(2, before)
  draw(1, after)
  const mark = start > from ? Math.round(((start - from) / span) * (columns - 1)) : -1
  return (
    <Box flexDirection="column">
      {cells.map((row, y) => (
        <Text key={`row-${y}`} wrap="clip">
          {row.map((c, x) => <Text key={`c-${x}`} color={c.color || '#3a3a3a'}>{c.dots ? String.fromCharCode(0x2800 + c.dots) : x === mark ? '┆' : ' '}</Text>)}
        </Text>
      ))}
    </Box>
  )
}

export default Chart
