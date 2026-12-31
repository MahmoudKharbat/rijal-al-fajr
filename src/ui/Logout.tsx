import { signOut } from 'firebase/auth'
import { useState } from 'react'
import { auth } from '../lib/firebase'

/** Top corner of every screen. Asks first: a tap by mistake while scanning would need the password again. */
export function Logout() {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <button className="logout" aria-label="خروج" title="خروج" onClick={() => setAsking(true)}>
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 16l-4-4 4-4M5 12h10" />
        </svg>
      </button>
      {asking && (
        <div className="dialog" role="dialog" aria-modal="true" aria-label="خروج">
          <div>
            <p>هل تريد الخروج من حسابك؟</p>
            <div className="row">
              <button className="danger" onClick={() => signOut(auth)}>خروج</button>
              <button onClick={() => setAsking(false)}>رجوع</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
