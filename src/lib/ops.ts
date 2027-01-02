/** Every write to the database. The matching checks are in firebase/firestore.rules. */
import {
  type Firestore, type Transaction, arrayRemove, arrayUnion, collection, doc, getDocFromServer,
  runTransaction, serverTimestamp, Timestamp,
} from 'firebase/firestore'
import type { Actor, Board, Method, Role, Season, Student } from './types'

export const SEASON_ID = '2026'
export const attendanceId = (date: string, studentId: string) => `${SEASON_ID}_${date}_${studentId}`

/** 128 random bits, URL-safe (22 characters). */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function auditEntry(actor: Actor, action: string, entity: string, before: unknown, after: unknown, reason = '') {
  return {
    actor: actor.uid, actorName: actor.name, action, entity,
    before: before ?? null, after: after ?? null, reason, createdAt: serverTimestamp(),
  }
}
const newAudit = (db: Firestore) => doc(collection(db, 'audit'))

/** On weak internet a request can hang for minutes. Give up with code 'timeout' so the screen is never stuck. */
async function limited<T>(work: () => Promise<T>, ms = 15_000): Promise<T> {
  if (navigator.onLine === false) throw { code: 'unavailable' }
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject({ code: 'timeout' }), ms) })
  try { return await Promise.race([work(), late]) } finally { clearTimeout(timer) }
}

/**
 * Every save goes through here. A transaction, unlike a batch, fails when offline instead of waiting in a queue.
 * After a timeout the last request may still arrive, so the result is unknown, but nothing more is sent.
 */
async function save<T>(db: Firestore, write: (tx: Transaction) => Promise<T>, ms?: number): Promise<T> {
  let over = false
  try {
    return await limited(() => runTransaction(db, async (tx) => {
      const result = over ? undefined : await write(tx)
      if (over) throw new Error('timeout')
      return result as T
    }), ms)
  } finally { over = true }
}

// ---------- check-in ----------

export async function checkIn(
  db: Firestore, actor: Actor, student: Student, method: 'qr' | 'manual', date: string, scannedAt = new Date(), note = '',
): Promise<'ok' | 'duplicate'> {
  const ref = doc(db, 'attendance', attendanceId(date, student.id))
  try {
    return await save(db, async (tx) => {
      if ((await tx.get(ref)).exists()) return 'duplicate'
      tx.set(ref, {
        studentId: student.id, date, method, recordedBy: actor.uid,
        scannedAt: Timestamp.fromDate(scannedAt), createdAt: serverTimestamp(),
        ...(method === 'qr' ? { card: student.cardToken } : {}),
        ...(note ? { note } : {}),
      })
      tx.update(doc(db, 'boards', student.viewToken), { dates: arrayUnion(date), lastDate: date })
      return 'ok'
    }, 10_000)
  } catch (e) {
    // Another phone won the race: the rules reject our write because the record now exists.
    if ((e as { code?: string }).code === 'permission-denied' && (await limited(() => getDocFromServer(ref), 5_000)).exists()) return 'duplicate'
    throw e
  }
}

/** Home mode: the student records today from their own page, without a login. The rules check the time by the server's clock. */
export async function homeCheckIn(db: Firestore, viewToken: string, date: string): Promise<'ok' | 'duplicate'> {
  return save(db, async (tx) => {
    const ref = doc(db, 'boards', viewToken)
    const { studentId, dates } = (await tx.get(ref)).data() as Board
    if (dates.includes(date)) return 'duplicate'
    tx.set(doc(db, 'attendance', attendanceId(date, studentId)), {
      studentId, date, method: 'home', recordedBy: 'student', scannedAt: serverTimestamp(), createdAt: serverTimestamp(),
    })
    tx.update(ref, { dates: arrayUnion(date), lastDate: date })
    return 'ok'
  })
}

/** Removes one attendance record: a registrar's undo or an admin's correction. The rules require a reason. */
export async function removeAttendance(
  db: Firestore, actor: Actor, student: Student, date: string, action: 'undo' | 'correction', reason: string,
) {
  await save(db, async (tx) => {
    const ref = doc(db, 'attendance', attendanceId(date, student.id))
    const snap = await tx.get(ref)
    if (!snap.exists()) return
    const { method, recordedBy } = snap.data()
    const audit = newAudit(db)
    tx.delete(ref)
    tx.update(doc(db, 'boards', student.viewToken), { dates: arrayRemove(date), lastDate: date, auditId: audit.id })
    tx.set(audit, auditEntry(actor, action, ref.path, { date, method, recordedBy, name: student.fullName }, null, reason))
  })
}

/** Admin entry of past days. The note is optional for 'import'; the rules require one for 'correction'. */
export async function addDates(
  db: Firestore, actor: Actor, student: Student, dates: string[], method: Extract<Method, 'import' | 'correction'>, reason = '',
): Promise<number> {
  return save(db, async (tx) => {
    const refs = dates.map((d) => doc(db, 'attendance', attendanceId(d, student.id)))
    const snaps = await Promise.all(refs.map((r) => tx.get(r)))
    const fresh = dates.filter((_, i) => !snaps[i].exists())
    if (!fresh.length) return 0
    const audit = newAudit(db)
    for (const date of fresh) {
      tx.set(doc(db, 'attendance', attendanceId(date, student.id)), {
        studentId: student.id, date, method, recordedBy: actor.uid,
        scannedAt: null, createdAt: serverTimestamp(), auditId: audit.id, ...(reason ? { note: reason } : {}),
      })
    }
    tx.update(doc(db, 'boards', student.viewToken), {
      dates: arrayUnion(...fresh), lastDate: fresh[fresh.length - 1], auditId: audit.id,
    })
    tx.set(audit, auditEntry(actor, method, `students/${student.id}`, null, { dates: fresh, name: student.fullName }, reason))
    return fresh.length
  })
}

// ---------- students ----------

export interface StudentInput { fullName: string; grade: string; phone: string }

export async function addStudents(db: Firestore, actor: Actor, rows: StudentInput[]) {
  for (let i = 0; i < rows.length; i += 100) {
    // Ids are chosen before saving: if a reply is lost and the save is retried, nobody is added twice.
    const audit = newAudit(db)
    const part = rows.slice(i, i + 100).map((r) => ({ ...r, ref: doc(collection(db, 'students')), viewToken: newToken(), cardToken: newToken() }))
    await save(db, async (tx) => {
      for (const { ref, fullName, grade, phone, viewToken, cardToken } of part) {
        tx.set(ref, { fullName, grade, active: true, cardToken, oldCards: [], viewToken, auditId: audit.id })
        tx.set(doc(db, 'contacts', ref.id), { phone, auditId: audit.id })
        tx.set(doc(db, 'boards', viewToken), {
          studentId: ref.id, name: fullName, grade, cardToken, dates: [], lastDate: '', auditId: audit.id,
        })
      }
      tx.set(audit, auditEntry(actor, 'add-students', 'students', null, { names: part.map((r) => r.fullName) }))
    })
  }
}

export async function updateStudent(
  db: Firestore, actor: Actor, student: Student, next: StudentInput & { active: boolean },
) {
  await save(db, async (tx) => {
    const audit = newAudit(db)
    const { fullName, grade, active, phone } = next
    tx.update(doc(db, 'students', student.id), { fullName, grade, active, auditId: audit.id })
    tx.set(doc(db, 'contacts', student.id), { phone, auditId: audit.id })
    tx.update(doc(db, 'boards', student.viewToken), { name: fullName, grade, auditId: audit.id })
    tx.set(audit, auditEntry(actor, 'edit-student', `students/${student.id}`,
      { fullName: student.fullName, grade: student.grade, active: student.active }, { fullName, grade, active }))
  })
}

/** Permanently removes a student with their phone number, card and attendance. Only the audit entry stays. */
export async function deleteStudent(db: Firestore, actor: Actor, student: Student, reason: string) {
  await save(db, async (tx) => {
    const ref = doc(db, 'students', student.id), boardRef = doc(db, 'boards', student.viewToken)
    // Reading the summary here makes a check-in at the same moment restart this, so no record is left behind.
    const board = await tx.get(boardRef)
    if (!board.exists()) return
    const dates = [...(board.data().dates as string[])].sort()
    for (const date of dates) tx.delete(doc(db, 'attendance', attendanceId(date, student.id)))
    tx.delete(boardRef)
    tx.delete(doc(db, 'contacts', student.id))
    tx.delete(ref)
    // The rules and the daily backup both look for this exact id.
    tx.set(doc(db, 'audit', `delete-student_${student.id}`), auditEntry(actor, 'delete-student', ref.path,
      { name: student.fullName, grade: student.grade, dates }, null, reason))
  })
}

/** Students added before short links existed have no card code on their public page yet. */
export async function publishCard(db: Firestore, actor: Actor, student: Student) {
  await save(db, async (tx) => {
    const { cardToken } = (await tx.get(doc(db, 'students', student.id))).data()!
    const audit = newAudit(db)
    tx.update(doc(db, 'boards', student.viewToken), { cardToken, auditId: audit.id })
    tx.set(audit, auditEntry(actor, 'publish-card', `students/${student.id}`, null, { name: student.fullName }))
  })
}

export async function getPhone(db: Firestore, studentId: string): Promise<string> {
  return (await limited(() => getDocFromServer(doc(db, 'contacts', studentId)))).data()?.phone ?? ''
}

// ---------- staff and settings ----------

export async function saveStaff(
  db: Firestore, actor: Actor, uid: string, next: { name: string; username: string; role: Role; active: boolean; deleted?: boolean }, before: unknown,
) {
  await save(db, async (tx) => {
    const audit = newAudit(db)
    tx.set(doc(db, 'users', uid), { ...next, auditId: audit.id })
    tx.set(audit, auditEntry(actor, 'save-user', `users/${uid}`, before, next))
  })
}

export async function saveWindow(db: Firestore, actor: Actor, season: Season, opensMin: number, closesMin: number) {
  await save(db, async (tx) => {
    const audit = newAudit(db)
    tx.update(doc(db, 'seasons', SEASON_ID), { opensMin, closesMin, auditId: audit.id })
    tx.set(audit, auditEntry(actor, 'edit-season', `seasons/${SEASON_ID}`,
      { opensMin: season.opensMin, closesMin: season.closesMin }, { opensMin, closesMin }))
  })
}

export async function saveHomeMode(db: Firestore, actor: Actor, homeMode: boolean) {
  await save(db, async (tx) => {
    const audit = newAudit(db)
    tx.update(doc(db, 'seasons', SEASON_ID), { homeMode, auditId: audit.id })
    tx.set(audit, auditEntry(actor, 'home-mode', `seasons/${SEASON_ID}`, { homeMode: !homeMode }, { homeMode }))
  })
}

/** Saves the window of each day, or removes them all ({}) to return to the fixed times. */
export async function saveDailyWindows(db: Firestore, actor: Actor, windows: Record<string, number[]>) {
  await save(db, async (tx) => {
    const audit = newAudit(db), on = Object.keys(windows).length > 0
    tx.update(doc(db, 'seasons', SEASON_ID), { windows, auditId: audit.id })
    tx.set(audit, auditEntry(actor, 'daily-windows', `seasons/${SEASON_ID}`, { automatic: !on }, { automatic: on }))
  })
}

/** Marks a day as not counted, or counts it again. Attendance already recorded on it is kept, but ignored while it is marked. */
export async function saveSkipped(db: Firestore, actor: Actor, date: string, skip: boolean) {
  await save(db, async (tx) => {
    const audit = newAudit(db)
    tx.update(doc(db, 'seasons', SEASON_ID), { skipped: skip ? arrayUnion(date) : arrayRemove(date), auditId: audit.id })
    tx.set(audit, auditEntry(actor, 'skip-day', `seasons/${SEASON_ID}`, { date, skipped: !skip }, { date, skipped: skip }))
  })
}
