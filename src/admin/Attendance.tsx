import { collection, onSnapshot, query, type Timestamp, where } from 'firebase/firestore'
import { type ReactNode, useEffect, useState } from 'react'
import { dayName, localTime, seasonDates, shortDate, toHHMM } from '../lib/dates'
import { db } from '../lib/firebase'
import { attendanceId } from '../lib/ops'
import { PLACE, placeOf } from '../lib/place'
import { useData, useDates, useNow } from '../lib/store'
import type { Method, Student } from '../lib/types'
import { BoxGrid } from '../ui/BoxGrid'
import { errorText } from '../ui/errors'

const HOW: Record<Method, string> = { qr: 'بالبطاقة', manual: 'بالاسم', import: 'إدخال أيام سابقة', correction: 'تصحيح', home: 'من البيت' }

interface Stamp { id: string; date: string; method: Method; recordedBy: string; createdAt: Timestamp; note?: string; auditId?: string }
interface Audit { id: string; actor: string; actorName: string; action: string; before: { date?: string } | null; reason: string; createdAt: Timestamp }
interface Action { key: string; at: Timestamp; off: boolean; who: string; how: string; note: string; method?: Method }

/** Every action on each day of one student, latest first. The rules let only admins read this. */
function useActions(student: Student): { days: Map<string, Action[]>; error: string } {
  const { season } = useData()
  const { date: today } = useNow()
  const [users, setUsers] = useState<Map<string, string>>(new Map())
  const [stamps, setStamps] = useState<Stamp[]>([])
  const [audits, setAudits] = useState<Record<number, Audit[]>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    const fail = (e: unknown) => setError(errorText(e))
    // Cancelled days have no attendance record any more; their audit entries are found by the record's path.
    const paths = [`students/${student.id}`, ...seasonDates(season.startDate, season.endDate)
      .filter((d) => d <= today).map((d) => `attendance/${attendanceId(d, student.id)}`)]
    const parts = []
    for (let i = 0; i < paths.length; i += 30) parts.push(paths.slice(i, i + 30)) // the most an 'in' query takes
    const stops = [
      onSnapshot(collection(db, 'users'), (q) => setUsers(new Map(q.docs.map((d) => [d.id, d.data().username as string]))), fail),
      onSnapshot(query(collection(db, 'attendance'), where('studentId', '==', student.id)),
        (q) => setStamps(q.docs.map((d) => ({ id: d.id, ...d.data() }) as Stamp)), fail),
      ...parts.map((p, i) => onSnapshot(query(collection(db, 'audit'), where('entity', 'in', p)),
        (q) => setAudits((old) => ({ ...old, [i]: q.docs.map((d) => ({ id: d.id, ...d.data() }) as Audit) })), fail)),
    ]
    return () => stops.forEach((s) => s())
  }, [student.id, season.startDate, season.endDate, today])

  const log = Object.values(audits).flat(), reasons = new Map(log.map((a) => [a.id, a.reason]))
  const days = new Map<string, Action[]>()
  const add = (date: string, a: Action) => days.set(date, [...(days.get(date) ?? []), a])
  for (const s of stamps) add(s.date, {
    key: s.id, method: s.method, at: s.createdAt, off: false, who: s.method === 'home' ? 'الطالب' : users.get(s.recordedBy) ?? '…', how: HOW[s.method],
    note: s.note || (s.auditId && reasons.get(s.auditId)) || '',
  })
  for (const a of log) if (a.before?.date && (a.action === 'undo' || a.action === 'correction'))
    add(a.before.date, { key: a.id, at: a.createdAt, off: true, who: users.get(a.actor) ?? a.actorName, how: '', note: a.reason })
  for (const list of days.values()) list.sort((a, b) => b.at.toMillis() - a.at.toMillis())
  return { days, error }
}

const when = (t: Timestamp) => { const l = localTime(t.toDate()); return `${shortDate(l.date)} ${toHHMM(l.minutes)}` }

/**
 * View only; days are added and removed in the by-name screen.
 * Each day shows its latest action. A tap shows all of that day's actions with their notes.
 */
export function Attendance({ student }: { student: Student }) {
  const { season } = useData()
  const dates = useDates(student.id)
  const { date: today } = useNow()
  const { days, error } = useActions(student)
  const [day, setDay] = useState('')
  const info = new Map<string, ReactNode>([...days].map(([date, [a]]) => [date, (
    <span key="info" className={`info${a.off ? ' cancelled' : ''}`}>
      <bdi>{when(a.at)}</bdi>
      <bdi className="who">{a.who}</bdi>
      {a.off && <span>أُلغي</span>}
    </span>
  )]))
  const shownNow = [...days].flatMap(([d, list]) => (season.skipped?.includes(d) ? [] : list)).filter((a) => !a.off && a.method)
  const count = (p: 'home' | 'mosque') => shownNow.filter((a) => placeOf(a.method!) === p).length
  return (
    <section>
      <h2>الحضور <small>{dates.length}</small></h2>
      <p className="hint">في كل يوم آخر إجراء ومن قام به. اضغط على اليوم لرؤية الملاحظة.</p>
      <p className="places">{(['mosque', 'home'] as const).map((p) => <span key={p}>{PLACE[p]} <b>{count(p)}</b></span>)}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <BoxGrid start={season.startDate} end={season.endDate} today={today} stamped={dates} skipped={season.skipped} info={info} onTap={setDay} />
      {day && (
        <div className="dialog" role="dialog" aria-modal="true" aria-label="تفاصيل اليوم">
          <div>
            <p><b>{dayName(day)} <bdi>{shortDate(day)}</bdi></b></p>
            <ul className="list">
              {(days.get(day) ?? []).map((a) => (
                <li key={a.key}><span>
                  <b>{a.off ? 'أُلغي الحضور' : 'سُجّل الحضور'}{a.how && ` · ${a.how}`}</b>
                  <small><bdi>{when(a.at)}</bdi> · <bdi>{a.who}</bdi></small>
                  {a.note && <small>ملاحظة: {a.note}</small>}
                </span></li>
              ))}
            </ul>
            <button onClick={() => setDay('')}>إغلاق</button>
          </div>
        </div>
      )}
    </section>
  )
}
