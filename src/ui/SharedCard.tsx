import { doc, onSnapshot } from 'firebase/firestore'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { db } from '../lib/firebase'
import { SEASON_ID } from '../lib/ops'
import { useNow } from '../lib/store'
import type { Board, Season } from '../lib/types'
import { BoxGrid } from './BoxGrid'
import { gradeText } from './helpers'

const isToken = (t?: string) => !!t && /^[\w-]{22,64}$/.test(t)

/** Opened by students and parents from WhatsApp, without a login. View only: the rules refuse any write from here. */
export default function SharedCard({ cardToken, viewToken }: { cardToken: string; viewToken?: string }) {
  const valid = isToken(cardToken)
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (valid) void QRCode.toDataURL(cardToken, { width: 960, margin: 4, errorCorrectionLevel: 'M' }).then(setSrc)
  }, [cardToken, valid])
  return (
    <main className="notice shared">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
      <h1>مسابقة رجال الفجر</h1>
      {valid ? <>
        {src && <img className="shared-qr" src={src} alt="رمز البطاقة" />}
        <p>أظهر هذا الرمز عند تسجيل الحضور.</p>
        {src && <a className="btn primary" href={src} download="rijal-al-fajr.png">حفظ الصورة</a>}
        {/* Links sent before the history was added have no view token. */}
        {isToken(viewToken)
          ? <History key={viewToken} viewToken={viewToken!} />
          : <p className="hint">لعرض سجل الحضور، اطلب من المسؤول إرسال الرابط الجديد.</p>}
      </> : <p>الرابط غير صحيح. اطلب من المسؤول إرساله مرة أخرى.</p>}
    </main>
  )
}

/** undefined = loading, null = not there (the student was deleted) */
function History({ viewToken }: { viewToken: string }) {
  const { date: today } = useNow()
  const [board, setBoard] = useState<Board | null>()
  const [season, setSeason] = useState<Season | null>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const fail = () => setFailed(true)
    const stops = [
      onSnapshot(doc(db, 'boards', viewToken), (s) => setBoard(s.exists() ? (s.data() as Board) : null), fail),
      onSnapshot(doc(db, 'seasons', SEASON_ID), (s) => setSeason(s.exists() ? (s.data() as Season) : null), fail),
    ]
    return () => stops.forEach((s) => s())
  }, [viewToken])

  if (failed) return <p className="hint" role="status">تعذّر تحميل سجل الحضور. افتح الرابط مرة أخرى.</p>
  if (board === null || season === null) return <p className="hint" role="status">لا يوجد سجل حضور لهذا الرابط. راجع المسؤول.</p>
  if (!board || !season) return <p className="hint" role="status">جارٍ تحميل سجل الحضور…</p>
  return (
    <section className="history">
      <h2>{board.name}</h2>
      {board.grade && <p className="hint">{gradeText(board.grade)}</p>}
      <h2>سجل الحضور <small>{board.dates.length}</small></h2>
      <BoxGrid start={season.startDate} end={season.endDate} today={today} stamped={board.dates} />
    </section>
  )
}
