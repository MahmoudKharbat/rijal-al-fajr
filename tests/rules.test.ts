/** Runs the app's real write functions against the real security rules. */
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import {
  collection, deleteDoc, doc, type Firestore, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { addDays, localTime } from '../src/lib/dates'
import * as ops from '../src/lib/ops'
import type { Student } from '../src/lib/types'

let env: RulesTestEnvironment
const { date: today } = localTime()
const start = addDays(today, -55)
const utcOffsetMin = Math.round((Date.parse(`${today}T00:00:00Z`) + localTime().minutes * 60_000 - Date.now()) / 60_000 / 30) * 30

const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore
const A = { uid: 'admin1', name: 'مدير' }, S1 = { uid: 'st1', name: 'خاتم 1' }, S2 = { uid: 'st2', name: 'خاتم 2' }

const seed = (fn: (db: Firestore) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => { await fn(c.firestore() as unknown as Firestore) })
const setSeason = (patch: object) => seed((db) => updateDoc(doc(db, 'seasons', '2026'), patch))

async function student(): Promise<Student> {
  const s = (await getDocs(collection(as(A.uid), 'students'))).docs[0]
  return { id: s.id, ...s.data() } as Student
}
const board = async (s: Student) => (await getDoc(doc(as(A.uid), 'boards', s.viewToken))).data()!
const records = async () => (await getDocs(collection(as(A.uid), 'attendance'))).size
/** What the by-name screen asks for: this person's own check-ins today. */
const own = async (uid: string) => (await getDocs(query(collection(as(uid), 'attendance'), where('recordedBy', '==', uid), where('date', '==', today)))).size
const audits = async () => (await getDocs(collection(as(A.uid), 'audit'))).docs.map((d) => d.data())

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-fajr', firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8') },
  })
})
afterAll(() => env.cleanup())
beforeEach(async () => {
  await env.clearFirestore()
  await seed(async (db) => {
    await setDoc(doc(db, 'seasons', '2026'), {
      name: 't', startDate: start, endDate: today, opensMin: 0, closesMin: 1439, utcOffsetMin, locked: false,
    })
    for (const [id, role, active] of [['admin1', 'admin', true], ['st1', 'stamper', true], ['st2', 'stamper', true], ['gone', 'stamper', false]] as const)
      await setDoc(doc(db, 'users', id), { name: id, username: id, role, active })
  })
  await ops.addStudents(as(A.uid), A, [{ fullName: 'طالب تجريبي', grade: '4', phone: '0500000000' }])
})

describe('check-in', () => {
  it('records once; the second scan is a duplicate', async () => {
    const s = await student()
    expect(await ops.checkIn(as(S1.uid), S1, s, 'qr', today)).toBe('ok')
    expect(await ops.checkIn(as(S2.uid), S2, s, 'manual', today)).toBe('duplicate')
    expect((await board(s)).dates).toEqual([today])
    expect(await records()).toBe(1)
  })
  it('two phones at the same moment produce one record', async () => {
    const s = await student()
    const r = await Promise.all([S1, S2].map((u) => ops.checkIn(as(u.uid), u, s, 'qr', today)))
    expect(r.sort()).toEqual(['duplicate', 'ok'])
    expect((await board(s)).dates).toEqual([today])
    expect(await records()).toBe(1)
  })
  it('rejects a card whose code is not the current one', async () => {
    const s = await student()
    await seed((db) => updateDoc(doc(db, 'students', s.id), { cardToken: ops.newToken() }))
    await assertFails(ops.checkIn(as(S1.uid), S1, s, 'qr', today))
    expect(await ops.checkIn(as(S1.uid), S1, await student(), 'qr', today)).toBe('ok')
  })
  it('rejects other days, false clocks, closed window, inactive students and staff', async () => {
    const s = await student(), db = as(S1.uid)
    await assertFails(ops.checkIn(db, S1, s, 'qr', addDays(today, -1)))
    await assertFails(ops.checkIn(db, S1, s, 'qr', today, new Date(Date.now() - 3_600_000)))
    await assertFails(ops.checkIn(as('gone'), { uid: 'gone', name: '' }, s, 'qr', today))
    await assertFails(ops.checkIn(as('stranger'), { uid: 'stranger', name: '' }, s, 'qr', today))
    const m = localTime().minutes
    await setSeason(m > 720 ? { opensMin: 0, closesMin: 60 } : { opensMin: 1380, closesMin: 1439 })
    await assertFails(ops.checkIn(db, S1, s, 'qr', today))
    await setSeason({ opensMin: 0, closesMin: 1439 })
    await seed((d) => updateDoc(doc(d, 'students', s.id), { active: false }))
    await assertFails(ops.checkIn(db, S1, s, 'qr', today))
    expect(await records()).toBe(0)
  })
  it('locks stampers out after the season is locked', async () => {
    const s = await student()
    await setSeason({ locked: true })
    await assertFails(ops.checkIn(as(S1.uid), S1, s, 'qr', today))
    expect(await ops.checkIn(as(A.uid), A, s, 'qr', today)).toBe('ok')
  })
  it('rejects days outside the season', async () => {
    const s = await student()
    await setSeason({ endDate: addDays(today, -1) })
    await assertFails(ops.checkIn(as(S1.uid), S1, s, 'qr', today))
  })
  it('keeps record and summary in step: neither can be written alone', async () => {
    const s = await student(), db = as(S1.uid)
    await assertFails(updateDoc(doc(db, 'boards', s.viewToken), { dates: [today], lastDate: today }))
    await assertFails(setDoc(doc(db, 'attendance', ops.attendanceId(today, s.id)), {
      studentId: s.id, date: today, method: 'manual', recordedBy: S1.uid, scannedAt: Timestamp.now(), createdAt: serverTimestamp(),
    }))
  })
})

describe('home mode', () => {
  const visitor = () => env.unauthenticatedContext().firestore() as unknown as Firestore
  const closeWindow = () => setSeason(localTime().minutes > 720 ? { opensMin: 0, closesMin: 60 } : { opensMin: 1380, closesMin: 1439 })

  it('is off until an admin switches it on, and off again afterwards', async () => {
    const s = await student()
    await assertFails(ops.homeCheckIn(visitor(), s.viewToken, today))
    await assertFails(ops.saveHomeMode(as(S1.uid), S1, true))
    await assertFails(ops.saveHomeMode(visitor(), { uid: 'x', name: '' }, true))
    await ops.saveHomeMode(as(A.uid), A, true)
    expect(await ops.homeCheckIn(visitor(), s.viewToken, today)).toBe('ok')
    await ops.saveHomeMode(as(A.uid), A, false)
    expect((await board(s)).dates).toEqual([today])
    await ops.removeAttendance(as(A.uid), A, s, today, 'correction', 'لم يصلِّ')
    await assertFails(ops.homeCheckIn(visitor(), s.viewToken, today))
  })
  it('records once, marked as home, and agrees with the registrars', async () => {
    const s = await student()
    await setSeason({ homeMode: true })
    expect(await ops.homeCheckIn(visitor(), s.viewToken, today)).toBe('ok')
    expect(await ops.homeCheckIn(visitor(), s.viewToken, today)).toBe('duplicate')
    expect(await ops.checkIn(as(S1.uid), S1, s, 'qr', today)).toBe('duplicate')
    const saved = (await getDocs(collection(as(A.uid), 'attendance'))).docs.map((d) => d.data())
    expect(saved.map((d) => [d.method, d.recordedBy, d.date])).toEqual([['home', 'student', today]])
    await assertFails(ops.removeAttendance(as(S1.uid), S1, s, today, 'undo', 'خطأ'))
  })
  it('registrars still check in as before, and the student then sees it as done', async () => {
    const s = await student()
    await setSeason({ homeMode: true })
    expect(await ops.checkIn(as(S1.uid), S1, s, 'qr', today)).toBe('ok')
    expect(await ops.homeCheckIn(visitor(), s.viewToken, today)).toBe('duplicate')
  })
  it('accepts only today, inside the window, in an unlocked season, for an active student', async () => {
    const s = await student(), db = visitor()
    await setSeason({ homeMode: true, endDate: addDays(today, 5) })
    await assertFails(ops.homeCheckIn(db, s.viewToken, addDays(today, -1)))
    await assertFails(ops.homeCheckIn(db, s.viewToken, addDays(today, 1)))
    await closeWindow()
    await assertFails(ops.homeCheckIn(db, s.viewToken, today))
    await setSeason({ opensMin: 0, closesMin: 1439, locked: true })
    await assertFails(ops.homeCheckIn(db, s.viewToken, today))
    await setSeason({ locked: false, endDate: addDays(today, -1) })
    await assertFails(ops.homeCheckIn(db, s.viewToken, today))
    await setSeason({ endDate: today })
    await seed((d) => updateDoc(doc(d, 'students', s.id), { active: false }))
    await assertFails(ops.homeCheckIn(db, s.viewToken, today))
    expect(await records()).toBe(0)
  })
  it("follows the day's own window when there is one, for students and registrars", async () => {
    const s = await student(), key = today.replaceAll('-', ''), m = localTime().minutes
    const shut = m > 720 ? [0, 60] : [1380, 1439]
    await setSeason({ homeMode: true })
    await assertFails(ops.saveDailyWindows(as(S1.uid), S1, { [key]: [0, 1439] }))
    await ops.saveDailyWindows(as(A.uid), A, { [key]: shut })
    await assertFails(ops.homeCheckIn(visitor(), s.viewToken, today))
    await assertFails(ops.checkIn(as(S1.uid), S1, s, 'qr', today))
    await ops.saveDailyWindows(as(A.uid), A, { [key]: [0, 1439] })
    await closeWindow() // the fixed times no longer matter
    expect(await ops.homeCheckIn(visitor(), s.viewToken, today)).toBe('ok')
    await ops.removeAttendance(as(A.uid), A, s, today, 'correction', 'x')
    await ops.saveDailyWindows(as(A.uid), A, {})
    await assertFails(ops.homeCheckIn(visitor(), s.viewToken, today))
  })
  it('accepts no records on a day that is not counted, until it is restored', async () => {
    const s = await student()
    await setSeason({ homeMode: true })
    await assertFails(ops.saveSkipped(as(S1.uid), S1, today, true))
    await ops.saveSkipped(as(A.uid), A, today, true)
    await assertFails(ops.homeCheckIn(visitor(), s.viewToken, today))
    await assertFails(ops.checkIn(as(S1.uid), S1, s, 'qr', today))
    await assertFails(ops.addDates(as(A.uid), A, s, [today], 'import'))
    expect(await ops.addDates(as(A.uid), A, s, [addDays(today, -1)], 'import')).toBe(1)
    await ops.saveSkipped(as(A.uid), A, today, false)
    expect(await ops.homeCheckIn(visitor(), s.viewToken, today)).toBe('ok')
  })
  it('opens nothing else to people without a login', async () => {
    const s = await student(), db = visitor(), ref = doc(db, 'boards', s.viewToken)
    const record = { studentId: s.id, date: today, method: 'home', recordedBy: 'student', scannedAt: serverTimestamp(), createdAt: serverTimestamp() }
    await setSeason({ homeMode: true })
    // Without the link, or in halves, or under another name, nothing is saved.
    await assertFails(setDoc(doc(db, 'attendance', ops.attendanceId(today, s.id)), record))
    await assertFails(updateDoc(ref, { dates: [today], lastDate: today }))
    await assertFails(updateDoc(ref, { name: 'x' }))
    for (const change of [{ recordedBy: S1.uid }, { method: 'manual' }, { scannedAt: null }, { note: 'x' }]) {
      const batch = writeBatch(db)
      batch.set(doc(db, 'attendance', ops.attendanceId(today, s.id)), { ...record, ...change })
      batch.update(ref, { dates: [today], lastDate: today })
      await assertFails(batch.commit())
    }
    await assertFails(getDocs(collection(db, 'boards')))
    await assertFails(getDocs(collection(db, 'attendance')))
    await ops.homeCheckIn(db, s.viewToken, today)
    await assertFails(updateDoc(ref, { dates: [], lastDate: today }))
    await assertFails(deleteDoc(doc(db, 'attendance', ops.attendanceId(today, s.id))))
  })
})

describe('undo and corrections', () => {
  it('a stamper undoes only their own check-in, with an audit entry', async () => {
    const s = await student()
    await ops.checkIn(as(S1.uid), S1, s, 'qr', today)
    expect(await own(S1.uid)).toBe(1)
    await assertFails(ops.removeAttendance(as(S2.uid), S2, s, today, 'undo', 'خطأ'))
    await assertFails(ops.removeAttendance(as(S1.uid), S1, s, today, 'undo', ''))
    await ops.removeAttendance(as(S1.uid), S1, s, today, 'undo', 'خطأ')
    expect(await records()).toBe(0)
    expect((await board(s)).dates).toEqual([])
    expect((await audits()).some((a) => a.action === 'undo' && a.actor === S1.uid)).toBe(true)
    await assertFails(deleteDoc(doc(as(S1.uid), 'attendance', 'x')))
  })
  it('a record cannot be deleted without going through the audit', async () => {
    const s = await student()
    await ops.checkIn(as(S1.uid), S1, s, 'qr', today)
    const id = ops.attendanceId(today, s.id)
    await assertFails(deleteDoc(doc(as(S1.uid), 'attendance', id)))
    await assertFails(deleteDoc(doc(as(A.uid), 'attendance', id)))
  })
  it('a check-in can carry a note, and can be repeated after cancelling', async () => {
    const s = await student(), db = as(S1.uid), saved = async () => (await getDocs(collection(as(A.uid), 'attendance'))).docs[0].data()
    await assertFails(ops.checkIn(db, S1, s, 'manual', today, new Date(), 'x'.repeat(501)))
    await ops.checkIn(db, S1, s, 'manual', today, new Date(), 'نسي البطاقة')
    expect([(await saved()).note, (await saved()).recordedBy]).toEqual(['نسي البطاقة', S1.uid])
    await ops.removeAttendance(as(A.uid), A, s, today, 'correction', 'لم يحضر')
    expect(await ops.checkIn(db, S1, s, 'qr', today)).toBe('ok')
  })
  it('only admins can list who recorded whom', async () => {
    const s = await student(), db = as(S2.uid)
    await ops.checkIn(as(S1.uid), S1, s, 'qr', today)
    await assertFails(getDocs(collection(db, 'attendance')))
    await assertFails(getDocs(query(collection(db, 'attendance'), where('studentId', '==', s.id))))
    expect(await own(S2.uid)).toBe(0)
    expect(await ops.checkIn(db, S2, s, 'qr', today)).toBe('duplicate')
  })
  it('admin corrections need a reason', async () => {
    const s = await student(), db = as(A.uid)
    await assertFails(ops.addDates(db, A, s, [start], 'correction', ''))
    await ops.addDates(db, A, s, [start], 'correction', 'نسي البطاقة')
    await assertFails(ops.removeAttendance(db, A, s, start, 'correction', ''))
    await ops.removeAttendance(db, A, s, start, 'correction', 'خطأ')
    expect((await board(s)).dates).toEqual([])
  })
})

describe('old stamps import', () => {
  it('saves a full 56-day booklet at once and is safe to repeat', async () => {
    const s = await student()
    const all = Array.from({ length: 56 }, (_, i) => addDays(start, i))
    expect(await ops.addDates(as(A.uid), A, s, all.slice(0, 18), 'import')).toBe(18)
    expect(await ops.addDates(as(A.uid), A, s, all, 'import')).toBe(38)
    expect(await ops.addDates(as(A.uid), A, s, all, 'import')).toBe(0)
    expect((await board(s)).dates).toHaveLength(56)
    expect(await records()).toBe(56)
  })
  it('rejects days before the season, after it, in the future, or that do not exist', async () => {
    const s = await student(), db = as(A.uid)
    await assertFails(ops.addDates(db, A, s, [addDays(start, -1)], 'import'))
    await assertFails(ops.addDates(db, A, s, [addDays(today, 1)], 'import'))
    await setSeason({ endDate: addDays(today, 30) })
    await assertFails(ops.addDates(db, A, s, [addDays(today, 1)], 'import'))
    await setSeason({ startDate: '2020-01-01' })
    await assertFails(ops.addDates(db, A, s, ['2026-02-31'], 'import'))
  })
})

describe('January and February', () => {
  it('accepts dates written with leading zeros', async () => {
    const s = await student()
    await setSeason({ startDate: '2026-01-01' })
    const dates = ['2026-01-01', '2026-01-08', '2026-01-09', '2026-01-31', '2026-02-05']
    expect(await ops.addDates(as(A.uid), A, s, dates, 'import')).toBe(5)
  })
})

describe('permissions', () => {
  it('stampers cannot do admin work or read phones, staff or the audit log', async () => {
    const s = await student(), db = as(S1.uid)
    await assertSucceeds(getDocs(collection(db, 'students')))
    await assertFails(ops.addDates(db, S1, s, [start], 'import'))
    await assertFails(ops.addStudents(db, S1, [{ fullName: 'x', grade: '', phone: '' }]))
    await assertFails(ops.updateStudent(db, S1, s, { fullName: 'x', grade: '', phone: '', active: true }))
    await assertFails(ops.saveStaff(db, S1, S1.uid, { name: 'x', username: 'st1', role: 'admin', active: true }, null))
    await assertFails(ops.saveWindow(db, S1, { opensMin: 0, closesMin: 0 } as never, 0, 1439))
    await assertFails(getDoc(doc(db, 'contacts', s.id)))
    await assertFails(getDocs(collection(db, 'users')))
    await assertFails(getDocs(collection(db, 'audit')))
  })
  it('people without an active staff account see nothing', async () => {
    const s = await student()
    for (const db of [as('stranger'), as('gone'), env.unauthenticatedContext().firestore() as unknown as Firestore]) {
      await assertFails(getDocs(collection(db, 'students')))
      await assertFails(getDocs(collection(db, 'boards')))
      await assertFails(getDoc(doc(db, 'students', s.id)))
      await assertFails(getDoc(doc(db, 'contacts', s.id)))
      await assertFails(getDocs(collection(db, 'attendance')))
      await assertFails(setDoc(doc(db, 'users', 'stranger'), { role: 'admin', active: true }))
    }
  })
  it('a parent with the link can see one history and change nothing', async () => {
    const s = await student()
    await ops.addDates(as(A.uid), A, s, [start], 'import')
    const db = env.unauthenticatedContext().firestore() as unknown as Firestore, ref = doc(db, 'boards', s.viewToken)
    const seen = (await getDoc(ref)).data()!
    expect(seen.dates).toEqual([start])
    expect(Object.keys(seen).sort()).toEqual(['auditId', 'cardToken', 'dates', 'grade', 'lastDate', 'name', 'studentId'])
    await assertSucceeds(getDoc(doc(db, 'seasons', '2026')))
    await assertFails(getDocs(collection(db, 'seasons')))
    await assertFails(updateDoc(ref, { dates: [start, today], lastDate: today }))
    await assertFails(updateDoc(ref, { name: 'x' }))
    await assertFails(deleteDoc(ref))
    await assertFails(ops.checkIn(db, { uid: 'x', name: '' }, s, 'qr', today))
  })
  it('only an admin can put the card code on the public page', async () => {
    const s = await student()
    await seed((d) => updateDoc(doc(d, 'boards', s.viewToken), { cardToken: '' }))
    await assertFails(ops.publishCard(as(S1.uid), S1, s))
    await assertFails(updateDoc(doc(as(S1.uid), 'boards', s.viewToken), { cardToken: 'x' }))
    await ops.publishCard(as(A.uid), A, s)
    expect((await board(s)).cardToken).toBe(s.cardToken)
  })
  it('admins can manage, but nobody can edit the audit log', async () => {
    const s = await student(), db = as(A.uid)
    await ops.updateStudent(db, A, s, { fullName: 'اسم جديد', grade: '5', phone: '1', active: false })
    expect((await board(s)).name).toBe('اسم جديد')
    await ops.saveStaff(db, A, 'new', { name: 'x', username: 'new', role: 'stamper', active: true }, null)
    // A deleted registrar loses access at once.
    await assertSucceeds(getDocs(collection(as('st2'), 'students')))
    await ops.saveStaff(db, A, 'st2', { name: 'x', username: 'st2', role: 'stamper', active: false, deleted: true }, null)
    await assertFails(getDocs(collection(as('st2'), 'students')))
    const a = (await getDocs(collection(db, 'audit'))).docs[0].ref
    await assertFails(updateDoc(a, { reason: 'x' }))
    await assertFails(deleteDoc(a))
    await assertFails(updateDoc(doc(db, 'students', s.id), { fullName: 'no audit' }))
  })
})

describe('deleting a student', () => {
  const left = async () => Promise.all(['students', 'contacts', 'boards', 'attendance']
    .map(async (c) => (await getDocs(collection(as(A.uid), c))).size))

  it('removes everything for a full 56-day student, keeps others, and logs it', async () => {
    const s = await student()
    await ops.addStudents(as(A.uid), A, [{ fullName: 'طالب آخر', grade: '5', phone: '' }])
    const other = (await getDocs(collection(as(A.uid), 'students'))).docs.find((d) => d.id !== s.id)!
    await ops.addDates(as(A.uid), A, { id: other.id, ...other.data() } as Student, [start], 'import')
    await ops.addDates(as(A.uid), A, s, Array.from({ length: 56 }, (_, i) => addDays(start, i)), 'import')
    await ops.deleteStudent(as(A.uid), A, s, 'سُجّل مرتين')
    expect(await left()).toEqual([1, 1, 1, 1])
    const log = (await audits()).find((a) => a.action === 'delete-student')!
    expect([log.reason, log.before.name, log.before.dates.length]).toEqual(['سُجّل مرتين', s.fullName, 56])
    await assertFails(ops.checkIn(as(S1.uid), S1, s, 'qr', today))
  })
  it('is refused for stampers and without a reason', async () => {
    const s = await student()
    await ops.checkIn(as(S1.uid), S1, s, 'qr', today)
    await assertFails(ops.deleteStudent(as(S1.uid), S1, s, 'x'))
    await assertFails(ops.deleteStudent(as(A.uid), A, s, ''))
    expect(await left()).toEqual([1, 1, 1, 1])
  })
  it('cannot be done in parts or without the audit entry', async () => {
    const s = await student(), db = as(A.uid)
    await assertFails(deleteDoc(doc(db, 'students', s.id)))
    await assertFails(deleteDoc(doc(db, 'contacts', s.id)))
    await assertFails(deleteDoc(doc(db, 'boards', s.viewToken)))
    expect(await left()).toEqual([1, 1, 1, 0])
  })
})
