/** Dates are 'YYYY-MM-DD' strings. "Today" always means today in Jerusalem. */
export const TZ = 'Asia/Jerusalem'

const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function localTime(at: Date = new Date()): { date: string; minutes: number } {
  const p = Object.fromEntries(clock.formatToParts(at).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) }
}

const DAY = 86_400_000
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`)

export const addDays = (date: string, n: number) => new Date(utc(date) + n * DAY).toISOString().slice(0, 10)

export const boxNumber = (date: string, start: string) => Math.round((utc(date) - utc(start)) / DAY) + 1

export const inSeason = (date: string, start: string, end: string) => date >= start && date <= end

export function seasonDates(start: string, end: string): string[] {
  return Array.from({ length: boxNumber(end, start) }, (_, i) => addDays(start, i))
}

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const dayName = (date: string) => DAYS[new Date(utc(date)).getUTCDay()]
export const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`

export const toHHMM = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
export const fromHHMM = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))

interface Window { opensMin: number; closesMin: number; windows?: Record<string, number[]> }
/** The check-in window of one day. The same choice is made in firestore.rules. */
export function windowOf(date: string, s: Window): { opens: number; closes: number } {
  const [opens, closes] = s.windows?.[date.replaceAll('-', '')] ?? [s.opensMin, s.closesMin]
  return { opens, closes }
}

export type WindowState = 'open' | 'before' | 'after' | 'off-season' | 'skipped'
export function windowState(
  now: { date: string; minutes: number },
  s: { startDate: string; endDate: string; skipped?: string[] } & Window,
): WindowState {
  if (!inSeason(now.date, s.startDate, s.endDate)) return 'off-season'
  if (s.skipped?.includes(now.date)) return 'skipped'
  const { opens, closes } = windowOf(now.date, s)
  if (now.minutes < opens) return 'before'
  if (now.minutes > closes) return 'after'
  return 'open'
}
