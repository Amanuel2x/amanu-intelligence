// node --test console-src/src/components/dashboardcn/heatmap-cells.test.mjs
import assert from "node:assert/strict"
import test from "node:test"
import { heatmapCells } from "./heatmap-cells.ts"

test("each date lands in its week column and weekday row", () => {
  const cells = heatmapCells(new Date(2026, 11, 28), 84) // a Monday; the range crosses the autumn DST change
  const at = (key) => cells.find((c) => c.key === key)
  const pos = (key) => [at(key).column, at(key).row]
  assert.equal(new Set(cells.map((c) => c.key)).size, 84)
  assert.deepEqual(pos("2026-10-06"), [0, 2]) // first day, a Tuesday
  assert.deepEqual(pos("2026-11-01"), [4, 0])
  assert.deepEqual(pos("2026-12-20"), [11, 0])
  assert.deepEqual(pos("2026-12-28"), [12, 1]) // today, last column
})
