import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { matchesName } from '../lib/arabic'
import { boxNumber, dayName, shortDate, toHHMM, windowOf, windowState } from '../lib/dates'
import { useData, useNow } from '../lib/store'
import type { Student } from '../lib/types'
import { gradeText } from '../lib/grades'
import { Camera } from './Camera'
import { useRecorder } from './record'

export function Stamper() {
  const { season, students, boards, me } = useData()
  const now = useNow()
  const state = windowState(now, season)
  const locked = season.locked && me.role !== 'admin'
  const open = state === 'open' && !locked
  const { busy, result, working, show, record: save, outcome } = useRecorder()
  const [query, setQuery] = useState('')
  const lastSeen = useRef({ text: '', at: 0 })

  const record = useCallback(async (s: Student, method: 'qr' | 'manual') => {
    const r = await save(s, method)
    if (method === 'manual' && (r === 'ok' || r === 'duplicate')) setQuery('')
    // A card still held in front of the camera is tried again by itself.
    if (r === 'timeout' || r === 'unavailable') lastSeen.current.text = ''
  }, [save])

  const onCode = useCallback((text: string) => {
    if (working.current) return
    // The same card staying in front of the camera is not a second scan.
    const t = Date.now(), same = text === lastSeen.current.text && t - lastSeen.current.at < 2000
    lastSeen.current = { text, at: t }
    if (same) return
    const s = students.find((x) => x.cardToken === text)
    if (s?.active) return void record(s, 'qr')
    if (s) return show({ kind: 'error', title: 'الطالب غير فعّال', name: s.fullName, detail: 'راجع المسؤول' })
    const old = students.find((x) => x.oldCards?.includes(text))
    show(old
      ? { kind: 'error', title: 'بطاقة ملغاة', name: old.fullName, detail: 'سجّله بالاسم، واطلب منه البطاقة الجديدة' }
      : { kind: 'error', title: 'بطاقة غير معروفة', detail: 'ابحث عن الطالب بالاسم' })
  }, [students, record, show])

  // Time spent on a result screen must not make the same card count as "seen again".
  useEffect(() => { if (!result) lastSeen.current.at = Date.now() }, [result])

  const count = useMemo(() => [...boards.values()].filter((b) => b.dates.includes(now.date)).length, [boards, now.date])
  const found = useMemo(
    () => (query.trim() ? students.filter((s) => s.active && matchesName(s.fullName, query)).slice(0, 20) : []), [students, query])

  return (
    <main className="stamper with-tabs">
      <header className="bar">
        <div>
          <strong>{dayName(now.date)} <bdi>{shortDate(now.date)}</bdi></strong>
          {state !== 'off-season' && <span>اليوم {boxNumber(now.date, season.startDate)} من {boxNumber(season.endDate, season.startDate)}</span>}
        </div>
        <div className="count"><b>{count}</b><span>حضروا اليوم</span></div>
      </header>

      {open ? <Camera paused={busy || !!result} onCode={onCode} /> : <Closed state={locked ? 'locked' : state} {...windowOf(now.date, season)} />}

      <section className="search">
        {open && <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالاسم" aria-label="ابحث بالاسم" enterKeyHint="search" />}
        {open && query.trim() && !found.length && <p className="hint">لا يوجد طالب بهذا الاسم.</p>}
        {open && <ul className="list">
          {found.map((s) => {
            const done = boards.get(s.id)?.dates.includes(now.date)
            return (
              <li key={s.id}>
                <span><b>{s.fullName}</b><small>{gradeText(s.grade)}</small></span>
                {done ? <em>مسجّل</em> : <button className="primary" disabled={busy} onClick={() => record(s, 'manual')}>حضر</button>}
              </li>
            )
          })}
        </ul>}
      </section>

      {outcome}
    </main>
  )
}

export function Closed({ state, opens, closes }: { state: string; opens: number; closes: number }) {
  const text: Record<string, string> = {
    before: 'لم يبدأ وقت التسجيل بعد', after: 'انتهى وقت التسجيل اليوم',
    'off-season': 'اليوم خارج أيام المسابقة', locked: 'أُغلقت المسابقة', skipped: 'هذا اليوم لا يُحسب في المسابقة',
  }
  return (
    <div className="closed">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
      <h2>{text[state]}</h2>
      {(state === 'before' || state === 'after') && <p>التسجيل من <bdi>{toHHMM(opens)}</bdi> حتى <bdi>{toHHMM(closes)}</bdi></p>}
    </div>
  )
}
