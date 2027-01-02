import { seasonDates } from './dates'
import { GRADES, gradeText } from './grades'
import { currentStreak, longestStreak } from './streak'

export interface Entry { id: string; name: string; grade: string; dates: string[] }
export interface Row { id: string; name: string; grade: string; total: number; longest: number; current: number; rank: number }
export type RankBy = 'total' | 'longest'

/** Best first. The other measure breaks ties; students equal in both share a place, and the next place is skipped (1, 1, 3). */
export function leaderboard(entries: Entry[], today: string, by: RankBy, skipped: string[] = []): Row[] {
  const other: RankBy = by === 'total' ? 'longest' : 'total'
  const rows = entries.map((e) => ({
    id: e.id, name: e.name, grade: e.grade, total: new Set(e.dates).size,
    longest: longestStreak(e.dates, skipped), current: currentStreak(e.dates, today, skipped), rank: 0,
  })).sort((a, b) => b[by] - a[by] || b[other] - a[other] || a.name.localeCompare(b.name, 'ar'))
  rows.forEach((r, i) => {
    const p = rows[i - 1]
    r.rank = p && p[by] === r[by] && p[other] === r[other] ? p.rank : i + 1
  })
  return rows
}

/** How many came on each counted day from the start of the season up to `last`. */
export function perDay(entries: Entry[], start: string, last: string, skipped: string[] = []): { date: string; count: number }[] {
  if (last < start) return []
  const count = new Map<string, number>()
  for (const e of entries) for (const d of new Set(e.dates)) count.set(d, (count.get(d) ?? 0) + 1)
  return seasonDates(start, last).filter((d) => !skipped.includes(d)).map((date) => ({ date, count: count.get(date) ?? 0 }))
}

/** Share of possible attendances per grade, 0 to 1, in school order. */
export function perGrade(entries: Entry[], days: string[]): { grade: string; students: number; rate: number }[] {
  const wanted = new Set(days), groups = new Map<string, { students: number; came: number }>()
  for (const e of entries) {
    const g = gradeText(e.grade), v = groups.get(g) ?? { students: 0, came: 0 }
    v.students++; v.came += [...new Set(e.dates)].filter((d) => wanted.has(d)).length
    groups.set(g, v)
  }
  const order = GRADES.map(gradeText), place = (g: string) => (order.includes(g) ? order.indexOf(g) : g ? order.length : order.length + 1)
  return [...groups].map(([grade, v]) => ({ grade, students: v.students, rate: days.length ? v.came / (v.students * days.length) : 0 }))
    .sort((a, b) => place(a.grade) - place(b.grade) || a.grade.localeCompare(b.grade, 'ar'))
}
