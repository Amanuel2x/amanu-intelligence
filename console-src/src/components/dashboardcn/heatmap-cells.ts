// Calendar placement for the heatmap: column = week (Sunday first), row = weekday (0 = Sunday).
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** The `days` calendar days ending at `end`, oldest first, each with its grid position. */
export function heatmapCells(end: Date, days: number) {
  // The Date constructor counts calendar days, so a 23 or 25 hour DST day cannot shift anything.
  const range = Array.from({ length: days }, (_, i) => new Date(end.getFullYear(), end.getMonth(), end.getDate() - (days - 1 - i)))
  const offset = range[0].getDay()
  return range.map((date, i) => ({ date, key: dayKey(date), column: Math.floor((i + offset) / 7), row: date.getDay() }))
}
