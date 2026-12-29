// A figure that rolls to its new value instead of jumping. It holds its width, so nothing beside it moves.
import type { ClientModule } from 'claude-code'
import { k, usd } from './format'

type Props = { value: number; unit: 'usd' | 'tokens'; color: string }

const Count: ClientModule<Props, { shown: number; target: number }> = ({ value, unit, color }, surface) => {
  const { Text } = surface.elements
  if (surface.state === undefined) {
    surface.setState({ shown: value, target: value })
    surface.every(50, () => {
      const s = surface.state
      if (!s || s.shown === s.target) return
      const gap = s.target - s.shown
      // a quarter of what is left each frame, so it starts fast and settles in about half a second
      const isThere = surface.isMotionReduced || !surface.isWindowFocused || Math.abs(gap) < Math.max(0.005, Math.abs(s.target) * 0.015)
      surface.setState({ ...s, shown: isThere ? s.target : s.shown + gap / 4 })
    })
  } else if (surface.state.target !== value) surface.setState({ ...surface.state, target: value })

  const face = unit === 'usd' ? usd : k
  return <Text wrap="clip" weight="bold" color={color}>{face(surface.state?.shown ?? value).padStart(face(value).length)}</Text>
}

export default Count
