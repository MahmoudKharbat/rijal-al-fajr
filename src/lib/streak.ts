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

/** Days in a row without attendance, going back from `last` to the start of the season. */
export function missedInARow(dates: string[], start: string, last: string): number {
  const set = new Set(dates)
  let n = 0
  for (let d = last; d >= start && !set.has(d); d = addDays(d, -1)) n++
  return n
}

/** Counted days in correct Arabic. */
export const daysText = (n: number) => n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n % 100 >= 3 && n % 100 <= 10 ? `${n} أيام` : n % 100 >= 11 ? `${n} يومًا` : `${n} يوم`

/** Consecutive days up to today; still alive if today's prayer isn't recorded yet. */
export function currentStreak(dates: string[], today: string): number {
  const set = new Set(dates)
  let d = set.has(today) ? today : addDays(today, -1)
  let n = 0
  while (set.has(d)) { n++; d = addDays(d, -1) }
  return n
}
