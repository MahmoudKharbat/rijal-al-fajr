import { addDays } from './dates'

// In all of these, `skipped` are days that are not counted: a streak continues across them.

/** The next (1) or previous (-1) day that counts. */
function step(date: string, by: 1 | -1, skipped: string[]): string {
  let d = addDays(date, by)
  while (skipped.includes(d)) d = addDays(d, by)
  return d
}

export function longestStreak(dates: string[], skipped: string[] = []): number {
  const set = new Set(dates)
  let best = 0
  for (const d of set) {
    if (set.has(step(d, -1, skipped))) continue
    let n = 0
    for (let x = d; set.has(x); x = step(x, 1, skipped)) n++
    best = Math.max(best, n)
  }
  return best
}

/** Days in a row without attendance, going back from `last` to the start of the season. */
export function missedInARow(dates: string[], start: string, last: string, skipped: string[] = []): number {
  const set = new Set(dates)
  let n = 0
  for (let d = skipped.includes(last) ? step(last, -1, skipped) : last; d >= start && !set.has(d); d = step(d, -1, skipped)) n++
  return n
}

/** Counted days in correct Arabic. */
export const daysText = (n: number) => n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n % 100 >= 3 && n % 100 <= 10 ? `${n} أيام` : n % 100 >= 11 ? `${n} يومًا` : `${n} يوم`

/** Consecutive days up to today; still alive if today's prayer isn't recorded yet. */
export function currentStreak(dates: string[], today: string, skipped: string[] = []): number {
  const set = new Set(dates)
  let d = set.has(today) ? today : step(today, -1, skipped)
  let n = 0
  while (set.has(d)) { n++; d = step(d, -1, skipped) }
  return n
}
