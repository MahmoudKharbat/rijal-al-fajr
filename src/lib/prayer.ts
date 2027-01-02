import { fromHHMM, seasonDates } from './dates'
import type { Season } from './types'

/** Fajr and sunrise at the mosque, day by day from the 1st. Copied from its yearly MAWAQIT calendar (PDF, January and February 2027). */
const TIMES: Record<string, string> = {
  '2027-01': `
    5:13-6:37 5:13-6:37 5:13-6:37 5:13-6:37 5:14-6:38 5:14-6:38 5:14-6:38
    5:14-6:38 5:14-6:38 5:14-6:38 5:14-6:38 5:14-6:38 5:14-6:38 5:14-6:38
    5:14-6:38 5:14-6:37 5:14-6:37 5:14-6:37 5:14-6:37 5:14-6:36 5:14-6:36
    5:13-6:36 5:13-6:36 5:13-6:35 5:13-6:35 5:12-6:35 5:12-6:34 5:12-6:33
    5:11-6:33 5:11-6:32 5:10-6:32`,
  '2027-02': `
    5:10-6:31 5:09-6:30 5:09-6:30 5:08-6:29 5:07-6:28 5:07-6:28 5:06-6:27
    5:06-6:26 5:05-6:25 5:04-6:24 5:03-6:24 5:03-6:23 5:02-6:22 5:01-6:21
    5:00-6:20 4:59-6:19 4:58-6:18 4:58-6:17 4:57-6:16 4:56-6:15 4:55-6:14
    4:54-6:13 4:53-6:12 4:52-6:11 4:51-6:10 4:50-6:09 4:49-6:08 4:47-6:06`,
}

export function prayerTimes(date: string): { fajr: number; sunrise: number } | undefined {
  const day = TIMES[date.slice(0, 7)]?.trim().split(/\s+/)[Number(date.slice(8)) - 1]
  if (!day) return undefined
  const [fajr, sunrise] = day.split('-').map((t) => fromHHMM(t.padStart(5, '0')))
  return { fajr, sunrise }
}

/**
 * The check-in window of each day of the season: from Fajr to the last minute before sunrise. Keys are like '20270102'.
 * Days that are not in the calendar are left out, and keep the fixed times.
 */
export function seasonWindows(s: Pick<Season, 'startDate' | 'endDate'>): Record<string, number[]> {
  const windows: Record<string, number[]> = {}
  for (const d of seasonDates(s.startDate, s.endDate)) {
    const t = prayerTimes(d)
    if (t) windows[d.replaceAll('-', '')] = [t.fajr, t.sunrise - 1]
  }
  return windows
}
