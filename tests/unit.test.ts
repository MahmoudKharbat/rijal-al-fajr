import { describe, expect, it } from 'vitest'
import { matchesName, normalize } from '../src/lib/arabic'
import { boxNumber, dayName, inSeason, localTime, seasonDates, windowState } from '../src/lib/dates'
import { decodeCsv, parseTable } from '../src/lib/parse-students'
import { currentStreak, longestStreak } from '../src/lib/streak'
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

describe('streaks', () => {
  it('finds the longest run across months, ignoring order and repeats', () => {
    expect(longestStreak([])).toBe(0)
    expect(longestStreak(['2027-01-01', '2026-12-30', '2026-12-31', '2026-12-31', '2026-12-12', '2026-12-13'])).toBe(3)
  })
  it('keeps the current streak alive until today is missed', () => {
    const d = ['2026-12-26', '2026-12-27', '2026-12-28']
    expect(currentStreak(d, '2026-12-28')).toBe(3)
    expect(currentStreak(d, '2026-12-29')).toBe(3)
    expect(currentStreak(d, '2026-12-30')).toBe(0)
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

describe('student import', () => {
  it('reads headers in any order, restores phone zeros, reports duplicates', () => {
    const r = parseTable([
      ['الصف', 'الاسم الثلاثي', 'رقم الهاتف'],
      ['4', 'طالب تجريبي أول', 501234567],
      ['5', 'طالب تجريبي اول', ''],
      ['5', 'طالب موجود سابقا', ''],
      ['6', '', '0500000000'],
      ['', '', ''],
    ], ['طالب موجود سابقاً'])
    expect(r.rows).toEqual([{ fullName: 'طالب تجريبي أول', grade: '4', phone: '0501234567' }])
    expect(r.duplicates).toHaveLength(2)
    expect(r.skipped).toBe(1)
  })
  it('reads Windows-1256 CSV from Arabic Excel', () => {
    const bytes = new Uint8Array([0xc7, 0xe1, 0xc7, 0xd3, 0xe3, 0x0a, 0xda, 0xe3, 0xd1])
    expect(decodeCsv(bytes.buffer)).toEqual([['الاسم'], ['عمر']])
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
    const link = cardLink('https://x.test/app/', { cardToken: 'a'.repeat(22), viewToken: 'b'.repeat(21) + '_' })
    const url = new URL(whatsappLink('972501234567', 'أحمد & سامي', link))
    expect(url.pathname).toBe('/972501234567')
    expect(url.searchParams.get('text')).toContain('أحمد & سامي')
    expect(url.searchParams.get('text')!.endsWith(`#/qr/${'a'.repeat(22)}/${'b'.repeat(21)}_/card`)).toBe(true)
  })
})
