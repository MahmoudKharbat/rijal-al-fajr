import { signInWithEmailAndPassword } from 'firebase/auth'
import { type FormEvent, useState } from 'react'
import { auth, loginEmail } from '../lib/firebase'
import { errorText } from './errors'

export function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setError('')
    try { await signInWithEmailAndPassword(auth, loginEmail(String(f.get('username'))), String(f.get('password'))) }
    catch (err) { setError(errorText(err)); setBusy(false) }
  }
  return (
    <main className="login">
      <form className="frame" onSubmit={submit}>
        <img src={`${import.meta.env.BASE_URL}logo.png`} alt="مسجد صلاح الدين" />
        <h1>مسابقة رجال الفجر</h1>
        <label>اسم المستخدم
          <input name="username" dir="ltr" autoCapitalize="none" autoCorrect="off" autoComplete="username" required />
        </label>
        <label>كلمة المرور
          <input name="password" type="password" dir="ltr" autoComplete="current-password" required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'دخول'}</button>
      </form>
    </main>
  )
}
