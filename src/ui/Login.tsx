import { signInWithEmailAndPassword } from 'firebase/auth'
import { type FormEvent, useState } from 'react'
import { auth, loginEmail } from '../lib/firebase'
import { errorText } from './errors'

/** From package.json; set in vite.config.ts. */
declare const __APP_VERSION__: string

export function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)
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
        <div className="field">
          <label htmlFor="password">كلمة المرور</label>
          <div className="password">
            <input id="password" name="password" type={visible ? 'text' : 'password'} dir="ltr"
              autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="current-password" required />
            <button type="button" aria-controls="password" aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              onClick={() => setVisible(!visible)}>{visible ? 'إخفاء' : 'إظهار'}</button>
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'دخول'}</button>
        <p className="version">الإصدار <bdi>{__APP_VERSION__}</bdi></p>
      </form>
    </main>
  )
}
