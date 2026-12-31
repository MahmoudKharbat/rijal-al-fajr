import { signOut } from 'firebase/auth'
import { Component, lazy, type ReactNode, Suspense, useEffect } from 'react'
import { auth } from './lib/firebase'
import { DataProvider, useRoute, useSession, useSlow } from './lib/store'
import { Login } from './ui/Login'
import { Logout } from './ui/Logout'

// Loaded only when needed, so a parent's page does not download the scanner.
const ByName = lazy(() => import('./stamper/ByName').then((m) => ({ default: m.ByName })))
const Stamper = lazy(() => import('./stamper/Stamper').then((m) => ({ default: m.Stamper })))
const Admin = lazy(() => import('./admin/Admin'))
const SharedCard = lazy(() => import('./ui/SharedCard'))

function Notice({ text, exit, retry }: { text: string; exit?: boolean; retry?: boolean }) {
  return (
    <main className="notice">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
      <p>{text}</p>
      {retry && <button className="primary" onClick={() => location.reload()}>إعادة المحاولة</button>}
      {exit && <button onClick={() => signOut(auth)}>خروج</button>}
    </main>
  )
}
function Loading() {
  const slow = useSlow()
  return <Notice text={slow ? 'الاتصال بالإنترنت ضعيف. ما زلنا نحاول التحميل…' : 'جارٍ التحميل…'} retry={slow} />
}
const loading = <Loading />

/** Without this any error, such as a screen file replaced by an update, leaves a blank page. */
export class Guard extends Component<{ children: ReactNode }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    return this.state.broken ? <Notice text="تعذّر فتح هذه الشاشة. قد يكون هناك تحديث جديد أو انقطع الاتصال." retry /> : this.props.children
  }
}

export function App() {
  const { user, staff } = useSession()
  const route = useRoute()
  // '{viewToken}/' in the links sent now; '/c/{viewToken}' and '/qr/{cardToken}/{viewToken}' in older ones.
  const short = /^[\w-]{22}\/?$/.test(route)
  const [, page, ...codes] = (short ? `/c/${route}` : route).split('/')
  const shared = page === 'c' || page === 'qr'
  // Saves the app on staff phones for quick opening. Parents skip it: it would download the whole app.
  useEffect(() => {
    if (!shared && import.meta.env.PROD) navigator.serviceWorker?.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  }, [shared])
  if (shared) {
    const [viewToken, oldCard] = page === 'c' ? codes : [codes[1], codes[0]]
    return <Suspense fallback={loading}><SharedCard key={route} viewToken={viewToken} oldCard={page === 'qr' ? oldCard : undefined} /></Suspense>
  }
  if (user === undefined) return loading
  if (user === null) return <Login />
  if (staff === undefined) return loading
  if (staff === null) return <Notice text="هذا الحساب غير مفعّل. تواصل مع المسؤول." exit />
  return (
    <DataProvider me={staff} fallback={(failed) => failed
      ? <Notice text="تعذّر تحميل البيانات. تأكد من الاتصال ثم أعد المحاولة." retry exit /> : loading}>
      <Suspense fallback={loading}>
        {route === '/stamps' ? <ByName /> : staff.role === 'admin' && route !== '/' ? <Admin route={route} /> : <Stamper />}
      </Suspense>
      <Logout />
      <Tabs route={route} admin={staff.role === 'admin'} />
    </DataProvider>
  )
}

function Tabs({ route, admin }: { route: string; admin: boolean }) {
  const items = [['/', 'المسح'], ['/stamps', 'ختم بالاسم']]
  if (admin) items.push(['/students', 'الطلاب'], ['/stats', 'الإحصائيات والترتيب'], ['/settings', 'الإعدادات'])
  return (
    <nav className="tabs">
      {items.map(([to, label]) => (
        <a key={to} href={`#${to}`} aria-current={(to === '/' ? !items.some(([t]) => t !== '/' && route.startsWith(t)) : route.startsWith(to)) ? 'page' : undefined}>{label}</a>
      ))}
    </nav>
  )
}
