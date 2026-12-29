import QRCode from 'qrcode'
import { type FormEvent, useEffect, useState } from 'react'
import { boxNumber, dayName, shortDate } from '../lib/dates'
import { db } from '../lib/firebase'
import { addDates, addStudents, getPhone, removeAttendance, updateStudent } from '../lib/ops'
import { useData, useDates, useNow } from '../lib/store'
import type { Student } from '../lib/types'
import { BoxGrid } from '../ui/BoxGrid'
import { errorText } from '../ui/errors'
import { leaveTo } from '../ui/helpers'

export function StudentPage({ id }: { id: string }) {
  const { students } = useData()
  const student = students.find((s) => s.id === id)
  if (id !== 'new' && !student) return <p className="hint">الطالب غير موجود.</p>
  return (
    <>
      <a className="back" href="#/students">الطلاب</a>
      <h1>{student ? student.fullName : 'طالب جديد'}</h1>
      <StudentForm student={student} />
      {student && <><Corrections student={student} /><CardCode student={student} /></>}
    </>
  )
}

function StudentForm({ student }: { student?: Student }) {
  const { actor } = useData()
  const [phone, setPhone] = useState<string | undefined>(student ? undefined : '')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (student) getPhone(db, student.id).then(setPhone, (e) => setStatus(errorText(e))) }, [student?.id])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget), leave = leaveTo()
    const text = (k: string) => String(f.get(k) ?? '').replace(/\s+/g, ' ').trim()
    const next = { fullName: text('fullName'), grade: text('grade'), phone: text('phone') }
    setBusy(true); setStatus('')
    try {
      if (student) { await updateStudent(db, actor, student, { ...next, active: f.get('active') === 'on' }); setStatus('حُفظت البيانات.') }
      else { await addStudents(db, actor, [next]); leave('#/students') }
    } catch (err) { setStatus(errorText(err)) }
    setBusy(false)
  }
  return (
    <form className="card" onSubmit={submit}>
      <label>الاسم الثلاثي<input name="fullName" defaultValue={student?.fullName} maxLength={100} required /></label>
      <label>الصف<input name="grade" defaultValue={student?.grade} maxLength={40} /></label>
      <label>هاتف ولي الأمر
        <input key={phone === undefined ? 'wait' : 'ready'} name="phone" type="tel" dir="ltr" defaultValue={phone} disabled={phone === undefined} maxLength={30} />
      </label>
      {student && <label className="check"><input type="checkbox" name="active" defaultChecked={student.active} /> مشارك في المسابقة</label>}
      <button className="primary" disabled={busy || phone === undefined}>{student ? 'حفظ البيانات' : 'إضافة الطالب'}</button>
      {status && <p className="hint" role="status">{status}</p>}
    </form>
  )
}

function Corrections({ student }: { student: Student }) {
  const { season, actor } = useData()
  const dates = useDates(student.id)
  const { date: today } = useNow()
  const [day, setDay] = useState('')
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const removing = dates.includes(day)
  const close = () => { setDay(''); setReason('') }

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setStatus('')
    try {
      if (removing) await removeAttendance(db, actor, student, day, 'correction', reason.trim())
      else await addDates(db, actor, student, [day], 'correction', reason.trim())
      setStatus('حُفظ التصحيح.')
    } catch (err) { setStatus(errorText(err)) }
    setBusy(false); close()
  }
  return (
    <section>
      <h2>الحضور <small>{dates.length}</small></h2>
      <p className="hint">اضغط على أي يوم لتصحيحه. لإدخال أختام كثيرة استعمل <a href={`#/stamps/${student.id}`}>أختام سابقة</a>.</p>
      {status && <p className="hint" role="status">{status}</p>}
      <BoxGrid start={season.startDate} end={season.endDate} today={today} stamped={dates} onTap={setDay} tapStamped />
      {day && (
        <div className="dialog" role="dialog" aria-modal="true" aria-label="تصحيح الحضور">
          <form onSubmit={save}>
            <p>{removing ? 'حذف حضور' : 'إضافة حضور'} يوم <b>{dayName(day)} <bdi>{shortDate(day)}</bdi></b> (خانة {boxNumber(day, season.startDate)})</p>
            <label>السبب<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required autoFocus /></label>
            <div className="row">
              <button className={removing ? 'danger' : 'primary'} disabled={busy || !reason.trim()}>{removing ? 'حذف الحضور' : 'إضافة الحضور'}</button>
              <button type="button" onClick={close}>رجوع</button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}

function CardCode({ student }: { student: Student }) {
  const [src, setSrc] = useState('')
  useEffect(() => { void QRCode.toDataURL(student.cardToken, { width: 480, margin: 4, errorCorrectionLevel: 'M' }).then(setSrc) }, [student.cardToken])
  return (
    <section>
      <h2>رمز البطاقة</h2>
      {src && <img className="qr" src={src} alt={`رمز بطاقة ${student.fullName}`} />}
    </section>
  )
}
