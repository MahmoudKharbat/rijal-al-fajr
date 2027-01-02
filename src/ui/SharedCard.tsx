import { doc, onSnapshot } from 'firebase/firestore'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { db } from '../lib/firebase'
import { SEASON_ID } from '../lib/ops'
import { confirmed, countedOnly, known, useNow, useSlow } from '../lib/store'
import type { Board, Season } from '../lib/types'
import { BoxGrid } from './BoxGrid'
import { HomeCheckIn } from './HomeCheckIn'
import { gradeText } from '../lib/grades'

const isToken = (t?: string) => !!t && /^[\w-]{22,64}$/.test(t)

/**
 * Opened by students and parents from WhatsApp, without a login.
 * View only, except in home mode: then the rules let the student record today's prayer, and nothing else.
 * oldCard is the code inside links sent before short links existed.
 */
export default function SharedCard({ viewToken, oldCard }: { viewToken?: string; oldCard?: string }) {
  const { date: today } = useNow()
  // undefined = loading, null = not there (wrong link, or the student was deleted)
  const [saved, setBoard] = useState<Board | null | undefined>(isToken(viewToken) ? undefined : null)
  const [season, setSeason] = useState<Season | null>()
  const board = saved && season ? countedOnly(saved, season) : saved
  const [failed, setFailed] = useState(false)
  const slow = useSlow()
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!isToken(viewToken)) return
    const fail = () => setFailed(true)
    const stops = [
      onSnapshot(doc(db, 'boards', viewToken!), confirmed, (s) => { if (known(s)) setBoard(s.exists() ? (s.data() as Board) : null) }, fail),
      onSnapshot(doc(db, 'seasons', SEASON_ID), confirmed, (s) => { if (known(s)) setSeason(s.exists() ? (s.data() as Season) : null) }, fail),
    ]
    return () => stops.forEach((s) => s())
  }, [viewToken])

  const card = board?.cardToken || (isToken(oldCard) ? oldCard : undefined)
  useEffect(() => {
    if (card) void QRCode.toDataURL(card, { width: 960, margin: 4, errorCorrectionLevel: 'M' }).then(setSrc)
  }, [card])

  return (
    <main className="notice shared">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
      <h1>مسابقة رجال الفجر</h1>
      {board && season && <HomeCheckIn viewToken={viewToken!} board={board} season={season} />}
      {card && src && <>
        <img className="shared-qr" src={src} alt="رمز البطاقة" />
        <p>أظهر هذا الرمز عند تسجيل الحضور.</p>
        <a className="btn primary" href={src} download="rijal-al-fajr.png">حفظ الصورة</a>
      </>}
      {board && season ? (
        <section className="history">
          <h2>{board.name}</h2>
          {board.grade && <p className="hint">{gradeText(board.grade)}</p>}
          <h2>سجل الحضور <small>{board.dates.length}</small></h2>
          <BoxGrid start={season.startDate} end={season.endDate} today={today} stamped={board.dates} skipped={season.skipped} />
        </section>
      ) : <>
        <p className="hint" role="status">
          {failed || (slow && board !== null) ? 'تعذّر تحميل البيانات. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.'
            : board === null ? 'هذا الرابط قديم أو غير صحيح. اطلب من المسؤول إرسال رابط جديد.'
            : 'جارٍ التحميل…'}
        </p>
        {(failed || slow) && <button onClick={() => location.reload()}>إعادة المحاولة</button>}
      </>}
    </main>
  )
}
