import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth'
import { collection, onSnapshot } from 'firebase/firestore'
import { type FormEvent, useEffect, useState } from 'react'
import { dayName, fromHHMM, inSeason, shortDate, toHHMM, windowOf } from '../lib/dates'
import { auth, createLogin, db } from '../lib/firebase'
import { seasonWindows } from '../lib/prayer'
import { saveDailyWindows, saveHomeMode, saveSkipped, saveStaff, saveWindow } from '../lib/ops'
import { useData, useNow } from '../lib/store'
import type { Role, Staff } from '../lib/types'
import { errorText } from '../ui/errors'

const ROLE = { admin: 'مسؤول', stamper: 'مسجّل' }

/** Runs a form action and reports the outcome under the form. */
function useForm(action: (f: FormData) => Promise<string>) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setBusy(true); setStatus('')
    try { setStatus(await action(new FormData(form))); form.reset() } catch (err) { setStatus(errorText(err)) }
    setBusy(false)
  }
  return { onSubmit, busy, note: status && <p className="hint" role="status">{status}</p> }
}

export function Settings() {
  return (
    <>
      <h1>الإعدادات</h1>
      <WindowForm />
      <HomeMode />
      <SkippedDays />
      <Users />
      <PasswordForm />
    </>
  )
}

function WindowForm() {
  const { season, actor } = useData()
  const f = useForm(async (d) => {
    const opens = fromHHMM(String(d.get('opens'))), closes = fromHHMM(String(d.get('closes')))
    if (opens >= closes) return 'وقت البداية يجب أن يكون قبل وقت النهاية.'
    await saveWindow(db, actor, season, opens, closes)
    return 'حُفظ وقت التسجيل.'
  })
  const { date } = useNow(), auto = Object.keys(season.windows ?? {}).length > 0
  const follow = useForm(async () => {
    await saveDailyWindows(db, actor, auto ? {} : seasonWindows(season))
    return auto ? 'عاد الوقت الثابت.' : 'صار الوقت يتبع الفجر والشروق كل يوم.'
  })
  if (auto) {
    const w = windowOf(date, season)
    return (
      <form className="card" onSubmit={follow.onSubmit}>
        <h2>وقت التسجيل <small>تلقائي</small></h2>
        <p>اليوم من <b><bdi>{toHHMM(w.opens)}</bdi></b> حتى <b><bdi>{toHHMM(w.closes)}</bdi></b></p>
        <p className="hint">يبدأ التسجيل مع أذان الفجر وينتهي قبل الشروق بدقيقة، ويتغير وحده كل يوم للطلاب والمسجّلين.</p>
        <button disabled={follow.busy}>العودة إلى وقت ثابت (<bdi>{toHHMM(season.opensMin)} - {toHHMM(season.closesMin)}</bdi>)</button>{follow.note}
      </form>
    )
  }
  return (
    <>
    <form className="card" onSubmit={f.onSubmit}>
      <h2>وقت التسجيل</h2>
      <div className="pair" key={`${season.opensMin}-${season.closesMin}`}>
        <label>من<input type="time" name="opens" defaultValue={toHHMM(season.opensMin)} required /></label>
        <label>حتى<input type="time" name="closes" defaultValue={toHHMM(season.closesMin)} required /></label>
      </div>
      <button className="primary" disabled={f.busy}>حفظ الوقت</button>{f.note}
    </form>
    <form className="card" onSubmit={follow.onSubmit}>
      <h2>وقت يتبع الفجر والشروق</h2>
      <p className="hint">بدل الوقت الثابت، يبدأ التسجيل كل يوم مع أذان الفجر وينتهي قبل الشروق، للطلاب والمسجّلين.</p>
      <button className="primary" disabled={follow.busy}>تفعيل الوقت التلقائي</button>{follow.note}
    </form>
    </>
  )
}

/** Temporary way of recording while students cannot reach the mosque. Registrars' screens work the same either way. */
function HomeMode() {
  const { season, actor } = useData()
  const on = !!season.homeMode
  const f = useForm(async () => {
    await saveHomeMode(db, actor, !on)
    return on ? 'أُوقف التسجيل من البيت.' : 'فُتح التسجيل من البيت.'
  })
  return (
    <form className="card" onSubmit={f.onSubmit}>
      <h2>التسجيل من البيت <small>{on ? 'مفتوح' : 'متوقف'}</small></h2>
      <p className="hint">عند فتحه يسجّل الطالب صلاة الفجر بنفسه من رابطه، لليوم الحالي فقط وضمن وقت التسجيل أعلاه. يبقى المسح والختم بالاسم كما هما، وعند إيقافه يبقى ما سُجّل محفوظًا.</p>
      <button className={on ? '' : 'primary'} disabled={f.busy}>{on ? 'إيقاف التسجيل من البيت' : 'فتح التسجيل من البيت'}</button>{f.note}
    </form>
  )
}

/** For exceptional days, when nobody could pray as usual. */
function SkippedDays() {
  const { season, actor } = useData()
  const days = [...(season.skipped ?? [])].sort()
  const [error, setError] = useState('')
  const f = useForm(async (d) => {
    const date = String(d.get('date'))
    if (!inSeason(date, season.startDate, season.endDate)) return 'اختر يومًا من أيام المسابقة.'
    await saveSkipped(db, actor, date, true)
    return `يوم ${dayName(date)} ${shortDate(date)} لا يُحسب الآن.`
  })
  async function restore(date: string) {
    setError('')
    try { await saveSkipped(db, actor, date, false) } catch (e) { setError(errorText(e)) }
  }
  return (
    <form className="card" onSubmit={f.onSubmit}>
      <h2>أيام لا تُحسب</h2>
      <p className="hint">لا يمكن التسجيل في هذه الأيام، ولا تدخل في المجموع ولا الإحصائيات ولا الغياب، ولا تقطع الأيام المتتالية.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {days.length > 0 && <ul className="list">
        {days.map((d) => (
          <li key={d}><span><b>{dayName(d)} <bdi>{shortDate(d)}</bdi></b></span>
            <button type="button" aria-label={`احتساب ${dayName(d)} ${shortDate(d)}`} onClick={() => restore(d)}>احتسابه من جديد</button></li>
        ))}
      </ul>}
      <label>اليوم<input type="date" name="date" min={season.startDate} max={season.endDate} required /></label>
      <button className="primary" disabled={f.busy}>عدم احتساب هذا اليوم</button>{f.note}
    </form>
  )
}

function Users() {
  const { actor, me } = useData()
  const [users, setUsers] = useState<Staff[]>([])
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState<Staff>()
  const [busy, setBusy] = useState(false)
  useEffect(() => onSnapshot(collection(db, 'users'),
    (q) => setUsers(q.docs.map((d) => ({ id: d.id, ...d.data() }) as Staff)), (e) => setError(errorText(e))), [])

  const f = useForm(async (d) => {
    const username = String(d.get('username')).trim().toLowerCase(), name = String(d.get('name')).trim()
    const next = { name, username, role: d.get('role') as Role, active: true }
    await createLogin(username, String(d.get('password')), (uid) => saveStaff(db, actor, uid, next, null))
    return `أُنشئ حساب ${name}.`
  })
  async function toggle(u: Staff) {
    setError('')
    const before = { name: u.name, username: u.username, role: u.role, active: u.active }
    try { await saveStaff(db, actor, u.id, { ...before, active: !u.active }, before) } catch (e) { setError(errorText(e)) }
  }
  // The app cannot erase another person's login, so the account is blocked by the rules and hidden here.
  async function remove() {
    const u = removing!, before = { name: u.name, username: u.username, role: u.role, active: u.active }
    setBusy(true); setError('')
    try { await saveStaff(db, actor, u.id, { ...before, active: false, deleted: true }, before) } catch (e) { setError(errorText(e)) }
    setBusy(false); setRemoving(undefined)
  }
  return (
    <section className="card">
      <h2>المستخدمون</h2>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="list">
        {users.filter((u) => !u.deleted).map((u) => (
          <li key={u.id} className={u.active ? '' : 'off'}>
            <span><b>{u.name}</b><small><bdi>{u.username}</bdi> · {ROLE[u.role]}</small></span>
            {u.id !== me.id && u.id !== 'owner' && <div className="actions">
              <button onClick={() => toggle(u)}>{u.active ? 'إيقاف' : 'تفعيل'}</button>
              {u.role === 'stamper' && <button className="danger" aria-label={`حذف ${u.name}`} onClick={() => setRemoving(u)}>حذف</button>}
            </div>}
          </li>
        ))}
      </ul>
      {removing && (
        <div className="dialog" role="dialog" aria-modal="true" aria-label="حذف المسجّل">
          <div>
            <p>حذف حساب <b>{removing.name}</b> (<bdi>{removing.username}</bdi>) نهائيًا؟</p>
            <p className="hint">لن يستطيع الدخول بعد الآن. يبقى الحضور الذي سجّله كما هو، ولا يمكن إنشاء حساب جديد باسم المستخدم نفسه.</p>
            <div className="row">
              <button className="danger" disabled={busy} onClick={remove}>{busy ? 'جارٍ الحذف…' : 'حذف الحساب'}</button>
              <button disabled={busy} onClick={() => setRemoving(undefined)}>رجوع</button>
            </div>
          </div>
        </div>
      )}
      <form onSubmit={f.onSubmit}>
        <h3>حساب جديد</h3>
        <label>الاسم<input name="name" maxLength={60} required /></label>
        <label>اسم المستخدم (أحرف إنجليزية وأرقام)
          <input name="username" dir="ltr" pattern="[A-Za-z0-9_.\-]{3,30}" autoCapitalize="none" autoComplete="off" required /></label>
        <label>كلمة المرور (10 أحرف على الأقل)
          <input name="password" type="text" dir="ltr" minLength={10} autoCapitalize="none" autoComplete="off" required /></label>
        <label>الصلاحية<select name="role"><option value="stamper">{ROLE.stamper}</option><option value="admin">{ROLE.admin}</option></select></label>
        <button className="primary" disabled={f.busy}>إنشاء الحساب</button>{f.note}
      </form>
    </section>
  )
}

function PasswordForm() {
  const f = useForm(async (d) => {
    const user = auth.currentUser!
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, String(d.get('current'))))
    await updatePassword(user, String(d.get('next')))
    return 'تغيّرت كلمة المرور.'
  })
  return (
    <form className="card" onSubmit={f.onSubmit}>
      <h2>تغيير كلمة المرور</h2>
      <label>الحالية<input name="current" type="password" dir="ltr" autoComplete="current-password" required /></label>
      <label>الجديدة<input name="next" type="password" dir="ltr" minLength={10} autoComplete="new-password" required /></label>
      <button className="primary" disabled={f.busy}>تغيير</button>{f.note}
    </form>
  )
}
