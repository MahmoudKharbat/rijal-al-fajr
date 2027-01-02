import { onAuthStateChanged, type User } from 'firebase/auth'
import { collection, doc, type DocumentSnapshot, onSnapshot, type QuerySnapshot } from 'firebase/firestore'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { localTime } from './dates'
import { auth, db } from './firebase'
import { SEASON_ID } from './ops'
import type { Actor, Board, Season, Staff, Student } from './types'

/**
 * With no connection Firestore reports a document it never loaded as missing. Listen with `confirmed`, and
 * ignore such answers with `known`, so weak internet is not mistaken for a wrong link or a stopped account.
 */
export const confirmed = { includeMetadataChanges: true }
export const known = (s: DocumentSnapshot) => s.exists() || !s.metadata.fromCache

/** True once something has been loading for too long. */
export function useSlow(): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t) }, [])
  return slow
}

/** undefined = loading, null = signed out or no active account */
export function useSession(): { user: User | null | undefined; staff: Staff | null | undefined } {
  const [user, setUser] = useState<User | null | undefined>()
  const [staff, setStaff] = useState<Staff | null | undefined>()
  useEffect(() => onAuthStateChanged(auth, (u) => { setStaff(undefined); setUser(u) }), [])
  useEffect(() => {
    if (!user) return
    return onSnapshot(doc(db, 'users', user.uid), confirmed,
      (s) => { if (known(s)) setStaff(s.exists() && s.data().active ? ({ id: s.id, ...s.data() } as Staff) : null) },
      () => setStaff(null))
  }, [user])
  return { user, staff }
}

/** Leaves out days that are not counted, so no screen shows or adds them up. */
export const countedOnly = (b: Board, s: Season): Board =>
  s.skipped?.length ? { ...b, dates: b.dates.filter((d) => !s.skipped!.includes(d)) } : b

interface Data {
  me: Staff; actor: Actor; season: Season
  students: Student[]; boards: Map<string, Board>
}
const Ctx = createContext<Data | null>(null)
export const useData = () => useContext(Ctx)!
const none: string[] = []
export const useDates = (studentId: string) => useData().boards.get(studentId)?.dates ?? none

export function DataProvider({ me, children, fallback }: { me: Staff; children: ReactNode; fallback: (failed: boolean) => ReactNode }) {
  const [season, setSeason] = useState<Season>()
  const [students, setStudents] = useState<Student[]>()
  const [boards, setBoards] = useState<Map<string, Board>>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const fail = () => setFailed(true)
    const loaded = (q: QuerySnapshot) => !(q.empty && q.metadata.fromCache)
    const stops = [
      onSnapshot(doc(db, 'seasons', SEASON_ID), (s) => (s.exists() ? setSeason(s.data() as Season) : undefined), fail),
      onSnapshot(collection(db, 'students'), confirmed, (q) => loaded(q) && setStudents(
        q.docs.map((d) => ({ id: d.id, ...d.data() }) as Student).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'))), fail),
      onSnapshot(collection(db, 'boards'), confirmed, (q) => loaded(q) && setBoards(
        new Map(q.docs.map((d) => [d.data().studentId as string, d.data() as Board]))), fail),
    ]
    return () => stops.forEach((s) => s())
  }, [])
  const counted = useMemo(
    () => boards && season && new Map([...boards].map(([id, b]) => [id, countedOnly(b, season)])), [boards, season])
  const value = useMemo(
    () => (season && students && counted ? { me, actor: { uid: me.id, name: me.name }, season, students, boards: counted } : null),
    [me, season, students, counted])
  return value && !failed ? <Ctx value={value}>{children}</Ctx> : <>{fallback(failed)}</>
}

/** Jerusalem time, refreshed often enough that the window opens and closes by itself. */
export function useNow() {
  const [now, setNow] = useState(() => localTime())
  useEffect(() => {
    const t = setInterval(() => setNow((old) => {
      const n = localTime()
      return n.date === old.date && n.minutes === old.minutes ? old : n
    }), 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

export function useRoute(): string {
  const [h, setH] = useState(location.hash.slice(1) || '/')
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || '/'); window.scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return h
}
