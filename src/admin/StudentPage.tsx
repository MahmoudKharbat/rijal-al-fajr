import QRCode from 'qrcode'
import { type FormEvent, useEffect, useState } from 'react'
import { boxNumber, dayName, shortDate } from '../lib/dates'
import { db } from '../lib/firebase'
import { addDates, addStudents, deleteStudent, getPhone, publishCard, reissueCard, removeAttendance, updateStudent } from '../lib/ops'
import { useData, useDates, useNow } from '../lib/store'
import type { Student } from '../lib/types'
import { cardLink, whatsappLink, whatsappNumber } from '../lib/whatsapp'
import { BoxGrid } from '../ui/BoxGrid'
import { errorText } from '../ui/errors'
import { leaveTo } from '../ui/helpers'

export function StudentPage({ id }: { id: string }) {
  const { students } = useData()
  const student = students.find((s) => s.id === id)
  const [phone, setPhone] = useState<string>()
  if (id !== 'new' && !student) return <p className="hint">الطالب غير موجود.</p>
  return (
    <>
      <a className="back" href="#/students">الطلاب</a>
      <h1>{student ? student.fullName : 'طالب جديد'}</h1>
      <StudentForm student={student} onPhone={setPhone} />
      {student && <><Corrections student={student} /><CardCode student={student} phone={phone} /><DeleteStudent student={student} /></>}
    </>
  )
}

/** onPhone reports the saved phone number, not what is being typed. */
function StudentForm({ student, onPhone }: { student?: Student; onPhone: (phone: string) => void }) {
  const { actor } = useData()
  const [phone, setPhone] = useState<string | undefined>(student ? undefined : '')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (student) getPhone(db, student.id).then((p) => { setPhone(p); onPhone(p) }, (e) => setStatus(errorText(e))) }, [student?.id])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget), leave = leaveTo()
    const text = (k: string) => String(f.get(k) ?? '').replace(/\s+/g, ' ').trim()
    const next = { fullName: text('fullName'), grade: text('grade'), phone: text('phone') }
    setBusy(true); setStatus('')
    try {
      if (student) { await updateStudent(db, actor, student, { ...next, active: f.get('active') === 'on' }); onPhone(next.phone); setStatus('حُفظت البيانات.') }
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
      <p className="hint">اضغط على أي يوم لتصحيحه. لإدخال أختام كثيرة استعمل <a href={`#/stamps/${student.id}`}>إدخال أيام سابقة</a>.</p>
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

function CardCode({ student, phone }: { student: Student; phone?: string }) {
  const { actor, boards } = useData()
  const [src, setSrc] = useState('')
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { void QRCode.toDataURL(student.cardToken, { width: 480, margin: 4, errorCorrectionLevel: 'M' }).then(setSrc) }, [student.cardToken])
  const close = () => { setAsking(false); setReason('') }
  const number = whatsappNumber(phone ?? '')
  // The link shows the code stored on the public page, so sending waits until that is up to date.
  const published = boards.get(student.id)?.cardToken === student.cardToken
  useEffect(() => {
    if (!published) publishCard(db, actor, student).catch((e) => setStatus(errorText(e)))
  }, [published, student.id])

  async function reissue(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setStatus('')
    try { await reissueCard(db, actor, student, reason.trim()); setStatus('أُلغيت البطاقة القديمة. اطبع البطاقة الجديدة.') }
    catch (err) { setStatus(errorText(err)) }
    setBusy(false); close()
  }
  return (
    <section>
      <h2>رمز البطاقة</h2>
      {src && <img className="qr" src={src} alt={`رمز بطاقة ${student.fullName}`} />}
      {status && <p className="hint" role="status">{status}</p>}
      <div className="row">
        {student.active && <a className="btn" href={`#/students/cards/${student.id}`}>طباعة البطاقة</a>}
        {student.active && number && published && <a className="btn whatsapp" href={whatsappLink(number, student.fullName, cardLink(student))} target="_blank" rel="noopener noreferrer">إرسال بواتساب</a>}
        <button onClick={() => setAsking(true)}>إصدار بطاقة بديلة</button>
      </div>
      {student.active && phone !== undefined && !number && <p className="hint">{phone ? 'رقم الهاتف لا يصلح لواتساب. صحّحه أعلاه ثم احفظ.' : 'للإرسال بواتساب، أضف رقم الهاتف أعلاه ثم احفظ.'}</p>}
      {asking && (
        <div className="dialog" role="dialog" aria-modal="true" aria-label="إصدار بطاقة بديلة">
          <form onSubmit={reissue}>
            <p>ستتوقف البطاقة والملصق الحاليان عن العمل، ويبقى الحضور كما هو.</p>
            <label>السبب<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required autoFocus /></label>
            <div className="row">
              <button className="danger" disabled={busy || !reason.trim()}>إلغاء القديمة وإصدار بديلة</button>
              <button type="button" onClick={close}>رجوع</button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}

function DeleteStudent({ student }: { student: Student }) {
  const { actor } = useData()
  const dates = useDates(student.id)
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function remove(e: FormEvent) {
    e.preventDefault()
    const leave = leaveTo()
    setBusy(true); setStatus('')
    try { await deleteStudent(db, actor, student, reason.trim()); leave('#/students') }
    catch (err) { setStatus(errorText(err)); setBusy(false) }
  }
  return (
    <section>
      <h2>حذف الطالب</h2>
      <p className="hint">إذا توقف الطالب عن المشاركة فقط، أزل علامة «مشارك في المسابقة» أعلاه ليبقى حضوره محفوظًا.</p>
      <div className="row"><button className="danger" onClick={() => setAsking(true)}>حذف الطالب</button></div>
      {asking && (
        <div className="dialog" role="dialog" aria-modal="true" aria-label="حذف الطالب">
          <form onSubmit={remove}>
            <p>حذف <b>{student.fullName}</b> نهائيًا؟ سيُحذف رقم الهاتف والبطاقة وسجل الحضور (عدد الأيام: {dates.length})، ولا يمكن التراجع من التطبيق.</p>
            <label>السبب<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required autoFocus /></label>
            {status && <p className="error" role="alert">{status}</p>}
            <div className="row">
              <button className="danger" disabled={busy || !reason.trim()}>{busy ? 'جارٍ الحذف…' : 'حذف نهائي'}</button>
              <button type="button" disabled={busy} onClick={() => { setAsking(false); setReason(''); setStatus('') }}>رجوع</button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
