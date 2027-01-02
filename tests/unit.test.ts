import { describe, expect, it } from 'vitest'
import { matchesName, normalize } from '../src/lib/arabic'
import { boxNumber, dayName, inSeason, localTime, seasonDates, toHHMM, windowOf, windowState } from '../src/lib/dates'
import { gradeText, knownGrade } from '../src/lib/grades'
import { leaderboard, perDay, perGrade } from '../src/lib/stats'
import { prayerTimes, seasonWindows } from '../src/lib/prayer'
import { currentStreak, daysText, longestStreak, missedInARow } from '../src/lib/streak'
import { wordOf, WORDS } from '../src/lib/words'
import { newToken } from '../src/lib/ops'
import { cardLink, whatsappLink, whatsappNumber } from '../src/lib/whatsapp'

const S = '2026-12-12', E = '2027-02-05'

describe('season boundaries', () => {
  it('accepts exactly the 56 booklet days', () => {
    expect(inSeason('2026-12-11', S, E)).toBe(false)
    expect(inSeason('2026-12-12', S, E)).toBe(true)
    expect(inSeason('2027-02-05', S, E)).toBe(true)
    expect(inSeason('2027-02-06', S, E)).toBe(false)
    expect(boxNumber('2026-12-12', S)).toBe(1)
    expect(boxNumber('2027-02-05', S)).toBe(56)
    expect(seasonDates(S, E)).toHaveLength(56)
  })
  it('matches weekdays printed in the booklet', () => {
    const d = seasonDates(S, E)
    expect([dayName(d[0]), dayName(d[20]), dayName(d[40]), dayName(d[55])]).toEqual(['السبت', 'الجمعة', 'الخميس', 'الجمعة'])
    expect(d[20]).toBe('2027-01-01')
  })
})

describe('Asia/Jerusalem day', () => {
  it('changes at 22:00 UTC in winter, not at UTC midnight', () => {
    expect(localTime(new Date('2026-12-28T21:59:59Z')).date).toBe('2026-12-28')
    expect(localTime(new Date('2026-12-28T22:00:00Z'))).toEqual({ date: '2026-12-29', minutes: 0 })
  })
  it('stays at UTC+2 for the whole season (the rules rely on this)', () => {
    for (const d of seasonDates(S, E)) expect(localTime(new Date(`${d}T03:00:00Z`))).toEqual({ date: d, minutes: 300 })
  })
  it('applies the check-in window', () => {
    const s = { startDate: S, endDate: E, opensMin: 300, closesMin: 390 }
    const at = (iso: string) => windowState(localTime(new Date(iso)), s)
    expect(at('2026-12-29T02:59:59Z')).toBe('before')
    expect(at('2026-12-29T03:00:00Z')).toBe('open')
    expect(at('2026-12-29T04:30:59Z')).toBe('open')
    expect(at('2026-12-29T04:31:00Z')).toBe('after')
    expect(at('2026-12-11T03:30:00Z')).toBe('off-season')
  })
})

describe('window that follows Fajr and sunrise', () => {
  const season = { startDate: S, endDate: E, utcOffsetMin: 120, opensMin: 300, closesMin: 390 }
  it("has the mosque's calendar times", () => {
    const hm = (d: string) => { const t = prayerTimes(d)!; return [t.fajr, t.sunrise].map(toHHMM) }
    expect(hm('2027-01-01')).toEqual(['05:13', '06:37'])
    expect(hm('2027-01-20')).toEqual(['05:14', '06:36'])
    expect(hm('2027-01-31')).toEqual(['05:10', '06:32'])
    expect(hm('2027-02-05')).toEqual(['05:07', '06:28'])
    expect(prayerTimes('2026-12-31')).toBeUndefined()
  })
  it('covers every day from 1 January to the end, changing slowly', () => {
    const w = Object.values(seasonWindows(season))
    expect(w).toHaveLength(36)
    w.forEach(([o, c], i) => {
      expect(c - o).toBeGreaterThan(75); expect(c - o).toBeLessThan(90)
      if (i) expect(Math.abs(o - w[i - 1][0]) + Math.abs(c - w[i - 1][1])).toBeLessThanOrEqual(2)
    })
  })
  it("uses the day's own times when there are any, otherwise the fixed ones", () => {
    const auto = { ...season, windows: seasonWindows(season) }
    expect(windowOf('2027-01-02', auto)).toEqual({ opens: 313, closes: 396 })
    expect(windowOf('2026-12-31', auto)).toEqual({ opens: 300, closes: 390 })
    expect(windowOf('2027-01-02', { ...season, windows: {} })).toEqual({ opens: 300, closes: 390 })
    expect(windowState({ date: '2027-01-02', minutes: 312 }, auto)).toBe('before')
    expect(windowState({ date: '2027-01-02', minutes: 396 }, auto)).toBe('open')
    expect(windowState({ date: '2027-01-02', minutes: 397 }, auto)).toBe('after')
  })
})

it('shows one saying per day, in turn', () => {
  expect(wordOf(S, S)).toBe(WORDS[0])
  expect(seasonDates(S, E).every((d) => wordOf(d, S))).toBe(true)
})

describe('streaks', () => {
  it('counts days missed in a row, not before the season', () => {
    expect(missedInARow([], S, '2026-12-14')).toBe(3)
    expect(missedInARow(['2026-12-12'], S, '2026-12-14')).toBe(2)
    expect(missedInARow(['2026-12-14'], S, '2026-12-14')).toBe(0)
    expect(missedInARow([], S, '2026-12-11')).toBe(0)
    expect([1, 2, 3, 10, 11, 56].map(daysText)).toEqual(['يوم واحد', 'يومان', '3 أيام', '10 أيام', '11 يومًا', '56 يومًا'])
  })
  it('finds the longest run across months, ignoring order and repeats', () => {
    expect(longestStreak([])).toBe(0)
    expect(longestStreak(['2027-01-01', '2026-12-30', '2026-12-31', '2026-12-31', '2026-12-12', '2026-12-13'])).toBe(3)
  })
  it('passes over days that are not counted', () => {
    const d = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03'], off = ['2027-01-02']
    expect([longestStreak(d), longestStreak(d, off)]).toEqual([3, 4])
    expect([currentStreak(d, '2027-01-03'), currentStreak(d, '2027-01-03', off)]).toEqual([1, 4])
    expect(currentStreak(d.slice(0, 3), '2027-01-03', off)).toBe(3)
    expect(missedInARow(d.slice(0, 3), S, '2027-01-02', off)).toBe(0)
    expect(missedInARow(d.slice(0, 3), S, '2027-01-04', off)).toBe(2)
    expect(missedInARow([], S, S, [S])).toBe(0)
  })
  it('keeps the current streak alive until today is missed', () => {
    const d = ['2026-12-26', '2026-12-27', '2026-12-28']
    expect(currentStreak(d, '2026-12-28')).toBe(3)
    expect(currentStreak(d, '2026-12-29')).toBe(3)
    expect(currentStreak(d, '2026-12-30')).toBe(0)
  })
})

describe('statistics', () => {
  const e = (id: string, grade: string, ...dates: string[]) => ({ id, name: id, grade, dates })
  const list = [
    e('a', '4', '2026-12-12', '2026-12-14', '2026-12-16'), // 3 days, no run
    e('b', 'الرابع', '2026-12-12', '2026-12-13', '2026-12-14'), // 3 days in a row
    e('c', 'روضة', '2026-12-12', '2026-12-13', '2026-12-14'), e('d', ''),
  ]
  const places = (by: 'total' | 'longest', l = list) => leaderboard(l, '2026-12-16', by).map((r) => `${r.rank}${r.id}`)
  it('ranks by total, breaks ties by streak, and shares equal places', () => {
    expect(places('total')).toEqual(['1b', '1c', '3a', '4d'])
    expect(places('longest', [...list, e('f', '', '2026-12-12', '2026-12-13', '2026-12-15', '2026-12-16')])).toEqual(['1b', '1c', '3f', '4a', '5d'])
  })
  it('leaves days that are not counted out of the statistics', () => {
    expect(perDay(list, S, '2026-12-16', ['2026-12-15']).map((d) => d.date.slice(8))).toEqual(['12', '13', '14', '16'])
    expect(leaderboard(list, '2026-12-16', 'longest', ['2026-12-13', '2026-12-15'])[0].id).toBe('a')
    const s = { startDate: S, endDate: E, opensMin: 0, closesMin: 1439, skipped: ['2027-01-02'] }
    expect([windowState({ date: '2027-01-02', minutes: 330 }, s), windowState({ date: '2027-01-03', minutes: 330 }, s)]).toEqual(['skipped', 'open'])
  })
  it('counts each day, including empty ones', () => {
    expect(perDay(list, S, '2026-12-16').map((d) => d.count)).toEqual([3, 2, 3, 0, 1])
    expect(perDay(list, S, '2026-12-11')).toEqual([])
  })
  it('gives the rate per grade in school order, joining spellings', () => {
    expect(perGrade(list, ['2026-12-12', '2026-12-13'])).toEqual([
      { grade: 'روضة', students: 1, rate: 1 }, { grade: 'الصف الرابع', students: 2, rate: 0.75 }, { grade: '', students: 1, rate: 0 }])
    expect(perGrade(list, [])[0].rate).toBe(0)
  })
})

describe('Arabic search', () => {
  it('ignores hamza, taa marbuta, alef maqsura and diacritics', () => {
    expect(normalize('أَحْمَد  إيهاب')).toBe(normalize('احمد ايهاب'))
    expect(matchesName('حمزة مصطفى آدم', 'مصطفي حمزه')).toBe(true)
    expect(matchesName('حمزة مصطفى آدم', 'ادم')).toBe(true)
    expect(matchesName('حمزة مصطفى آدم', 'خالد')).toBe(false)
  })
})

describe('grades', () => {
  it('shows list, numeric and typed grades the same way everywhere', () => {
    for (const g of ['4', '٤', 'الرابع', 'الصف الرابع']) expect(gradeText(g)).toBe('الصف الرابع')
    expect([gradeText('1'), gradeText('12'), gradeText('روضة'), gradeText('بستان')]).toEqual(['الصف الأول', 'الصف الثاني عشر', 'روضة', 'بستان'])
    expect([gradeText(''), gradeText('4 ب'), knownGrade('4 ب'), knownGrade('13')]).toEqual(['', 'الصف 4 ب', undefined, undefined])
  })
})

it('tokens carry 128 bits and do not repeat', () => {
  const t = Array.from({ length: 500 }, newToken)
  expect(new Set(t).size).toBe(500)
  expect(t.every((x) => /^[\w-]{22}$/.test(x))).toBe(true)
})

describe('WhatsApp', () => {
  it('turns saved phone numbers into international form', () => {
    for (const p of ['050-123 4567', '501234567', '+972 50-123-4567', '00972501234567', '972501234567', '+972 (0)50 1234567', '٠٥٠١٢٣٤٥٦٧'])
      expect(whatsappNumber(p)).toBe('972501234567')
    expect(whatsappNumber('0591234567')).toBe('970591234567')
    expect(whatsappNumber('+962791234567')).toBe('962791234567')
  })
  it('refuses numbers it cannot be sure about', () => {
    for (const p of ['', 'لا يوجد', '04-6311234', '05012345', '0501234567 / 0521234567']) expect(whatsappNumber(p)).toBeNull()
  })
  it('puts the name and the card link in the message', () => {
    const link = cardLink({ viewToken: 'b'.repeat(21) + '_' })
    const url = new URL(whatsappLink('972501234567', 'أحمد & سامي', link))
    expect(url.pathname).toBe('/972501234567')
    expect(url.searchParams.get('text')).toContain('أحمد & سامي')
    expect(url.searchParams.get('text')!.endsWith(`https://rijalfajr.web.app/#${'b'.repeat(21)}_/`)).toBe(true)
  })
})
