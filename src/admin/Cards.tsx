import QRCode from 'qrcode'
import { useEffect, useMemo, useState } from 'react'
import { useData } from '../lib/store'
import type { Student } from '../lib/types'
import { gradeText } from '../ui/helpers'

/** Sizes are in styles.css. Stickers match standard 63.5 × 38.1 mm sheets (Avery L7160). */
const PER_PAGE = { card: 10, sticker: 21 }
type Kind = keyof typeof PER_PAGE

/** Prints QR cards or booklet stickers for all active students, or only one. */
export function Cards({ studentId }: { studentId?: string }) {
  const { students } = useData()
  const active = useMemo(() => students.filter((s) => s.active), [students])
  const [kind, setKind] = useState<Kind>('card')
  const [picked, setPicked] = useState<Set<string>>(() => new Set(studentId ? [studentId] : active.map((s) => s.id)))
  const [codes, setCodes] = useState<Map<string, string>>(new Map())
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    Promise.all(active.map(async (s) =>
      [s.cardToken, await QRCode.toDataURL(s.cardToken, { width: 480, margin: 4, errorCorrectionLevel: 'M' })] as const))
      .then((all) => { if (live) setCodes(new Map(all)) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [active])

  const chosen = active.filter((s) => picked.has(s.id))
  const ready = chosen.length > 0 && chosen.every((s) => codes.has(s.cardToken))
  const pages: Student[][] = []
  for (let i = 0; i < chosen.length; i += PER_PAGE[kind]) pages.push(chosen.slice(i, i + PER_PAGE[kind]))

  const toggle = (id: string) => setPicked((old) => {
    const n = new Set(old)
    if (!n.delete(id)) n.add(id)
    return n
  })

  return (
    <>
      <a className="back" href={studentId ? `#/students/${studentId}` : '#/students'}>{studentId ? 'صفحة الطالب' : 'الطلاب'}</a>
      <h1>طباعة البطاقات <small>{chosen.length}</small></h1>
      <div className="row">
        <label className="check"><input type="radio" name="kind" checked={kind === 'card'} onChange={() => setKind('card')} /> بطاقات</label>
        <label className="check"><input type="radio" name="kind" checked={kind === 'sticker'} onChange={() => setKind('sticker')} /> ملصقات للدفتر</label>
      </div>
      <details>
        <summary>اختيار الطلاب</summary>
        <div className="row">
          <button onClick={() => setPicked(new Set(active.map((s) => s.id)))}>الكل</button>
          <button onClick={() => setPicked(new Set())}>لا أحد</button>
        </div>
        <ul className="list">
          {active.map((s) => (
            <li key={s.id}><label className="check"><input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} /> {s.fullName}</label></li>
          ))}
        </ul>
      </details>
      <p className="hint">
        {kind === 'card' ? '10 بطاقات في كل ورقة A4. قصّها على الخطوط.' : '21 ملصقًا في كل ورقة A4، بمقاس 63.5 × 38.1 مم.'} اختر في نافذة الطباعة المقياس 100% وبدون هوامش.
      </p>
      {failed && <p className="error" role="alert">تعذّر تجهيز الرموز. أعد فتح الصفحة.</p>}
      <button className="primary" disabled={!ready} onClick={() => window.print()}>طباعة</button>
      <div className="sheets">
        {ready && pages.map((page, i) => (
          <div key={i} className={`sheet ${kind}s`}>
            {page.map((s) => (
              <div key={s.id} className={`print-${kind}`}>
                <img className="code" src={codes.get(s.cardToken)} alt="" />
                <div>
                  {kind === 'card' && <img className="mini-logo" src={`${import.meta.env.BASE_URL}logo.png`} alt="" />}
                  <b>{s.fullName}</b>
                  <span>{gradeText(s.grade)}</span>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
