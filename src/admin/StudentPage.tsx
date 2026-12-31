import QRCode from 'qrcode'
import { type FormEvent, useEffect, useState } from 'react'
import { db } from '../lib/firebase'
import { GRADES, knownGrade } from '../lib/grades'
import { addStudents, deleteStudent, getPhone, publishCard, reissueCard, updateStudent } from '../lib/ops'
import { useData, useDates, useNow } from '../lib/store'
import type { Student } from '../lib/types'
import { cardLink, whatsappLink, whatsappNumber } from '../lib/whatsapp'
import { BoxGrid } from '../ui/BoxGrid'
import { errorText } from '../ui/errors'
import { leaveTo } from '../ui/helpers'
import { DayLog } from './DayLog'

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
      {student && <><Attendance student={student} /><DayLog student={student} /><CardCode student={student} phone={phone} /><DeleteStudent student={student} /></>}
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
      <GradeField saved={student?.grade ?? ''} />
      <label>هاتف ولي الأمر
        <input key={phone === undefined ? 'wait' : 'ready'} name="phone" type="tel" dir="ltr" defaultValue={phone} disabled={phone === undefined} maxLength={30} />
      </label>
      {student && <label className="check"><input type="checkbox" name="active" defaultChecked={student.active} /> مشارك في المسابقة</label>}
      <button className="primary" disabled={busy || phone === undefined}>{student ? 'حفظ البيانات' : 'إضافة الطالب'}</button>
      {status && <p className="hint" role="status">{status}</p>}
    </form>
  )
}

const OTHER = 'other'

/** Pick from the list, or choose the last entry to type anything else. */
function GradeField({ saved }: { saved: string }) {
  const known = knownGrade(saved)
  const [choice, setChoice] = useState(known ?? (saved ? OTHER : ''))
  return (
    <>
      <label>الصف
        <select name={choice === OTHER ? undefined : 'grade'} value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">بدون صف</option>
          {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          <option value={OTHER}>كتابة صف آخر…</option>
        </select>
      </label>
      {choice === OTHER && <label>اكتب الصف<input name="grade" defaultValue={known ? '' : saved} maxLength={40} required autoFocus={!saved} /></label>}
    </>
  )
}

/** View only. Days are added and removed in the by-name screen. */
function Attendance({ student }: { student: Student }) {
  const { season } = useData()
  const dates = useDates(student.id)
  const { date: today } = useNow()
  return (
    <section>
      <h2>الحضور <small>{dates.length}</small></h2>
      <BoxGrid start={season.startDate} end={season.endDate} today={today} stamped={dates} />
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
