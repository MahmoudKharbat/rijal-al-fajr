import { useState } from 'react'
import { db } from '../lib/firebase'
import { addDates, removeAttendance } from '../lib/ops'
import { dayName, shortDate } from '../lib/dates'
import { useData, useDates, useNow } from '../lib/store'
import type { Student } from '../lib/types'
import { BoxGrid } from '../ui/BoxGrid'
import { errorText } from '../ui/errors'
import { NoteDialog } from '../ui/NoteDialog'
import { gradeText } from '../lib/grades'
import { leaveTo } from '../ui/helpers'

/** Admin entry of older days: opened from the by-name screen. Tap days, save, next; tap a recorded day to remove it. */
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
  const [note, setNote] = useState('')
  const [removing, setRemoving] = useState('')
  const toggle = (d: string) => dates.includes(d) ? setRemoving(d) : setPicked((old) => {
    const n = new Set(old)
    if (!n.delete(d)) n.add(d)
    return n
  })

  async function save() {
    const leave = leaveTo(), to = next ? `#/stamps/${next.id}` : '#/stamps'
    if (!picked.size) return leave(to)
    setBusy(true); setStatus('')
    try { await addDates(db, actor, student, [...picked].sort(), 'import', note.trim()); leave(to) }
    catch (e) { setStatus(errorText(e)); setBusy(false) }
  }
  return (
    <>
      <a className="back" href="#/stamps">كل الطلاب</a>
      <h1>{student.fullName}</h1>
      <p className="hint">اضغط على يوم فارغ لإضافته، أو على يوم مسجّل لحذفه. {gradeText(student.grade)}{student.grade && ' · '}المسجّل {dates.length}</p>
      <BoxGrid start={season.startDate} end={season.endDate} today={today} stamped={dates} skipped={season.skipped} picked={picked} onTap={toggle} tapStamped />
      {picked.size > 0 && <label>ملاحظة (اختياري)<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoComplete="off" /></label>}
      {removing && (
        <NoteDialog label="حذف حضور" action="حذف الحضور" danger required onClose={() => setRemoving('')}
          onSave={async (reason) => { await removeAttendance(db, actor, student, removing, 'correction', reason); setRemoving('') }}>
          حذف حضور يوم <b>{dayName(removing)} <bdi>{shortDate(removing)}</bdi></b>؟
        </NoteDialog>
      )}
      <div className="savebar">
        {status && <p className="error" role="alert">{status}</p>}
        <button className="primary" disabled={busy} onClick={save}>
          {busy ? 'جارٍ الحفظ…' : `${picked.size ? `حفظ ${picked.size}` : 'تخطٍّ'} ${next ? '← الطالب التالي' : 'وإنهاء'}`}
        </button>
      </div>
    </>
  )
}
