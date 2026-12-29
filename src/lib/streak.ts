import { addDays } from './dates'

export function longestStreak(dates: string[]): number {
  const set = new Set(dates)
  let best = 0
  for (const d of set) {
    if (set.has(addDays(d, -1))) continue
    let n = 1
    while (set.has(addDays(d, n))) n++
    best = Math.max(best, n)
  }
  return best
}

/** Consecutive days up to today; still alive if today's prayer isn't recorded yet. */
export function currentStreak(dates: string[], today: string): number {
  const set = new Set(dates)
  let d = set.has(today) ? today : addDays(today, -1)
  let n = 0
  while (set.has(d)) { n++; d = addDays(d, -1) }
  return n
}
