import { signOut } from 'firebase/auth'
import { lazy, Suspense } from 'react'
import { auth } from './lib/firebase'
import { DataProvider, useRoute, useSession } from './lib/store'
import { Stamper } from './stamper/Stamper'
import { Login } from './ui/Login'

const Admin = lazy(() => import('./admin/Admin'))
const SharedCard = lazy(() => import('./ui/SharedCard'))

function Notice({ text, exit }: { text: string; exit?: boolean }) {
  return (
    <main className="notice">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
      <p>{text}</p>
      {exit && <button onClick={() => signOut(auth)}>خروج</button>}
    </main>
  )
}
const loading = <Notice text="جارٍ التحميل…" />

export function App() {
  const { user, staff } = useSession()
  const route = useRoute()
  // '/c/{viewToken}', or '/qr/{cardToken}/{viewToken}' in links sent before short links existed.
  const [, page, ...codes] = route.split('/')
  if (page === 'c' || page === 'qr') {
    const [viewToken, oldCard] = page === 'c' ? codes : [codes[1], codes[0]]
    return <Suspense fallback={loading}><SharedCard key={route} viewToken={viewToken} oldCard={page === 'qr' ? oldCard : undefined} /></Suspense>
  }
  if (user === undefined) return loading
  if (user === null) return <Login />
  if (staff === undefined) return loading
  if (staff === null) return <Notice text="هذا الحساب غير مفعّل. تواصل مع المسؤول." exit />
  return (
    <DataProvider me={staff} fallback={(failed) => failed
      ? <Notice text="تعذّر تحميل البيانات. أغلق التطبيق وافتحه من جديد." exit /> : loading}>
      {staff.role === 'admin' && route !== '/' ? <Suspense fallback={loading}><Admin route={route} /></Suspense> : <Stamper />}
      {staff.role === 'admin' && <AdminNav route={route} />}
    </DataProvider>
  )
}

function AdminNav({ route }: { route: string }) {
  const items = [['/', 'المسح'], ['/students', 'الطلاب'], ['/stamps', 'أختام سابقة'], ['/settings', 'الإعدادات']]
  return (
    <nav className="tabs">
      {items.map(([to, label]) => (
        <a key={to} href={`#${to}`} aria-current={(to === '/' ? route === '/' : route.startsWith(to)) ? 'page' : undefined}>{label}</a>
      ))}
    </nav>
  )
}
