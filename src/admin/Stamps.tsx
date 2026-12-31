import { useState } from 'react'
import { db } from '../lib/firebase'
import { addDates } from '../lib/ops'
import { useData, useDates, useNow } from '../lib/store'
import type { Student } from '../lib/types'
import { BoxGrid } from '../ui/BoxGrid'
import { errorText } from '../ui/errors'
import { gradeText, leaveTo } from '../ui/helpers'

/** Fast entry of old paper stamps: open a student from the by-name screen, tap days, save, next. */
export function Stamps({ studentId }: { studentId?: string }) {
  const active = useData().students.filter((s) => s.active)
  const student = active.find((s) => s.id === studentId)
  if (!student) return <p className="hint">الطالب غير موجود أو غير فعّال.</p>
  return <Entry student={student} next={active[active.indexOf(student) + 1]} />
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
      <p className="hint">اضغط على الأيام المختومة في دفتره. {gradeText(student.grade)}{student.grade && ' · '}المسجّل {dates.length}</p>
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
