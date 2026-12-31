import { signOut } from 'firebase/auth'
import { Component, lazy, type ReactNode, Suspense } from 'react'
import { auth } from './lib/firebase'
import { DataProvider, useRoute, useSession, useSlow } from './lib/store'
import { ByName } from './stamper/ByName'
import { Stamper } from './stamper/Stamper'
import { Login } from './ui/Login'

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
      ? <Notice text="تعذّر تحميل البيانات. تأكد من الاتصال ثم أعد المحاولة." retry exit /> : loading}>
      {route === '/stamps' ? <ByName /> : staff.role === 'admin' && route !== '/' ? <Suspense fallback={loading}><Admin route={route} /></Suspense> : <Stamper />}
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
