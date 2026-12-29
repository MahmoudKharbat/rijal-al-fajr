import { useState } from 'react'
import { matchesName } from '../lib/arabic'
import { db } from '../lib/firebase'
import { addDates } from '../lib/ops'
import { useData, useDates, useNow } from '../lib/store'
import type { Student } from '../lib/types'
import { BoxGrid } from '../ui/BoxGrid'
import { errorText } from '../ui/errors'
import { gradeText, leaveTo } from '../ui/helpers'

/** Fast entry of old paper stamps: pick a student, tap days, save, next. */
export function Stamps({ studentId }: { studentId?: string }) {
  const { students, boards } = useData()
  const [q, setQ] = useState('')
  const active = students.filter((s) => s.active)
  const student = active.find((s) => s.id === studentId)
  if (student) return <Entry student={student} next={active[active.indexOf(student) + 1]} />
  const shown = q.trim() ? active.filter((s) => matchesName(s.fullName, q)) : active
  return (
    <>
      <h1>أختام سابقة</h1>
      <p className="hint">اختر الطالب، ثم اضغط على الأيام المختومة في دفتره.</p>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم" aria-label="ابحث بالاسم" />
      <ul className="list">
        {shown.map((s) => (
          <li key={s.id}><a href={`#/stamps/${s.id}`}>
            <span><b>{s.fullName}</b><small>{gradeText(s.grade)}</small></span><em>{boards.get(s.id)?.dates.length ?? 0}</em>
          </a></li>
        ))}
      </ul>
    </>
  )
}

function Entry({ student, next }: { student: Student; next?: Student }) {
  const { season, actor } = useData()
  const dates = useDates(student.id)
  const { date: today } = useNow()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const toggle = (d: string) => setPicked((old) => {
    const n = new Set(old)
    if (!n.delete(d)) n.add(d)
    return n
  })

  async function save() {
    const leave = leaveTo(), to = next ? `#/stamps/${next.id}` : '#/stamps'
    if (!picked.size) return leave(to)
    setBusy(true); setStatus('')
    try { await addDates(db, actor, student, [...picked].sort(), 'import'); leave(to) }
    catch (e) { setStatus(errorText(e)); setBusy(false) }
  }
  return (
    <>
      <a className="back" href="#/stamps">كل الطلاب</a>
      <h1>{student.fullName}</h1>
      <p className="hint">{gradeText(student.grade)}{student.grade && ' · '}المسجّل {dates.length}</p>
      <BoxGrid start={season.startDate} end={season.endDate} today={today} stamped={dates} picked={picked} onTap={toggle} />
      <div className="savebar">
        {status && <p className="error" role="alert">{status}</p>}
        <button className="primary" disabled={busy} onClick={save}>
          {busy ? 'جارٍ الحفظ…' : `${picked.size ? `حفظ ${picked.size}` : 'تخطٍّ'} ${next ? '← الطالب التالي' : 'وإنهاء'}`}
        </button>
      </div>
    </>
  )
}
