import { collection, onSnapshot, query, type Timestamp, where } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { dayName, localTime, seasonDates, shortDate, toHHMM } from '../lib/dates'
import { db } from '../lib/firebase'
import { attendanceId } from '../lib/ops'
import { useData, useNow } from '../lib/store'
import type { Method, Student } from '../lib/types'
import { errorText } from '../ui/errors'

const HOW: Record<Method, string> = { qr: 'بالبطاقة', manual: 'بالاسم', import: 'إدخال أيام سابقة', correction: 'تصحيح' }
const FEW = 7

interface Stamp { id: string; date: string; method: Method; recordedBy: string; createdAt: Timestamp; note?: string; auditId?: string }
interface Audit { id: string; actorName: string; action: string; before: { date?: string } | null; reason: string; createdAt: Timestamp }

/** Admins only (the rules refuse everyone else): who recorded or cancelled each day of one student, and why. */
export function DayLog({ student }: { student: Student }) {
  const { season } = useData()
  const { date: today } = useNow()
  const [names, setNames] = useState<Map<string, string>>()
  const [stamps, setStamps] = useState<Stamp[]>()
  const [audits, setAudits] = useState<Record<number, Audit[]>>({})
  const [error, setError] = useState('')
  const [all, setAll] = useState(false)

  useEffect(() => {
    const fail = (e: unknown) => setError(errorText(e))
    // Cancelled days have no attendance record any more; their audit entries are found by the record's path.
    const paths = [`students/${student.id}`, ...seasonDates(season.startDate, season.endDate)
      .filter((d) => d <= today).map((d) => `attendance/${attendanceId(d, student.id)}`)]
    const parts = []
    for (let i = 0; i < paths.length; i += 30) parts.push(paths.slice(i, i + 30)) // the most an 'in' query takes
    const stops = [
      onSnapshot(collection(db, 'users'), (q) => setNames(new Map(q.docs.map((d) => [d.id, d.data().name as string]))), fail),
      onSnapshot(query(collection(db, 'attendance'), where('studentId', '==', student.id)),
        (q) => setStamps(q.docs.map((d) => ({ id: d.id, ...d.data() }) as Stamp)), fail),
      ...parts.map((p, i) => onSnapshot(query(collection(db, 'audit'), where('entity', 'in', p)),
        (q) => setAudits((old) => ({ ...old, [i]: q.docs.map((d) => ({ id: d.id, ...d.data() }) as Audit) })), fail)),
    ]
    return () => stops.forEach((s) => s())
  }, [student.id, season.startDate, season.endDate, today])

  const log = Object.values(audits).flat()
  const reasons = new Map(log.map((a) => [a.id, a.reason]))
  const rows = [
    ...(stamps ?? []).map((s) => ({
      key: s.id, date: s.date, at: s.createdAt, off: false, who: names?.get(s.recordedBy) ?? '', how: HOW[s.method],
      note: s.note || (s.auditId && reasons.get(s.auditId)) || '',
    })),
    ...log.filter((a) => a.before?.date && (a.action === 'undo' || a.action === 'correction')).map((a) => ({
      key: a.id, date: a.before!.date!, at: a.createdAt, off: true, who: a.actorName, how: '', note: a.reason,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.toMillis() - a.at.toMillis())
  const when = (t: Timestamp) => { const l = localTime(t.toDate()); return `${shortDate(l.date)} ${toHHMM(l.minutes)}` }

  return (
    <section>
      <h2>من سجّل الحضور</h2>
      <p className="hint">يظهر هذا السجل للمسؤولين فقط.</p>
      {error ? <p className="error" role="alert">{error}</p>
        : !stamps || !names ? <p className="hint">جارٍ التحميل…</p>
        : !rows.length && <p className="hint">لا يوجد حضور مسجّل بعد.</p>}
      {names && <ul className="list">
        {(all ? rows : rows.slice(0, FEW)).map((r) => (
          <li key={r.key}>
            <span>
              <b>{dayName(r.date)} <bdi>{shortDate(r.date)}</bdi></b>
              <small>{r.off ? 'ألغاه' : 'سجّله'} {r.who || 'حساب غير معروف'}{r.how && ` · ${r.how}`} · <bdi>{when(r.at)}</bdi></small>
              {r.note && <small>ملاحظة: {r.note}</small>}
            </span>
            <em className={r.off ? 'cancelled' : ''}>{r.off ? 'أُلغي' : 'حاضر'}</em>
          </li>
        ))}
      </ul>}
      {rows.length > FEW && <button onClick={() => setAll(!all)}>{all ? 'عرض أقل' : `عرض الكل (${rows.length})`}</button>}
    </section>
  )
}
