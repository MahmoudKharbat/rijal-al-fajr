import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth'
import { collection, onSnapshot } from 'firebase/firestore'
import { type FormEvent, useEffect, useState } from 'react'
import { fromHHMM, toHHMM } from '../lib/dates'
import { auth, createLogin, db } from '../lib/firebase'
import { saveStaff, saveWindow } from '../lib/ops'
import { useData } from '../lib/store'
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
  return (
    <form className="card" onSubmit={f.onSubmit}>
      <h2>وقت التسجيل</h2>
      <div className="pair" key={`${season.opensMin}-${season.closesMin}`}>
        <label>من<input type="time" name="opens" defaultValue={toHHMM(season.opensMin)} required /></label>
        <label>حتى<input type="time" name="closes" defaultValue={toHHMM(season.closesMin)} required /></label>
      </div>
      <button className="primary" disabled={f.busy}>حفظ الوقت</button>{f.note}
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
