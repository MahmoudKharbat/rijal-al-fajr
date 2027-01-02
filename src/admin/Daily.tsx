import { collection, onSnapshot, query, type Timestamp, where } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { addDays, dayName, localTime, shortDate, toHHMM, windowState } from '../lib/dates'
import { db } from '../lib/firebase'
import { gradeText } from '../lib/grades'
import { PLACE, placeOf } from '../lib/place'
import { useData, useNow } from '../lib/store'
import { daysText, missedInARow } from '../lib/streak'
import type { Method } from '../lib/types'
import { errorText } from '../ui/errors'

interface Record { studentId: string; method: Method; createdAt: Timestamp | null }

/** One day at a glance: who recorded, when and from where, and who has been missing for some days. Admins only. */
export function Daily() {
  const { season, students, boards } = useData()
  const now = useNow()
  const last = now.date < season.endDate ? now.date : season.endDate
  const [picked, setPicked] = useState<string>()
  const date = picked ?? last
  const [loaded, setLoaded] = useState<{ date: string; records: Record[] }>()
  const [error, setError] = useState('')
  useEffect(() => {
    setError('')
    return onSnapshot(query(collection(db, 'attendance'), where('date', '==', date)),
      (q) => setLoaded({ date, records: q.docs.map((d) => d.data() as Record) }), (e) => setError(errorText(e)))
  }, [date])

  if (last < season.startDate) return <><h1>المتابعة اليومية</h1><p className="hint">لم تبدأ المسابقة بعد.</p></>
  const records = new Map(loaded?.date === date ? loaded.records.map((r) => [r.studentId, r]) : [])
  const active = students.filter((s) => s.active)
  const at = (id: string) => records.get(id)?.createdAt?.toMillis() ?? Infinity // not yet confirmed by the server: last
  const came = active.filter((s) => records.has(s.id)).sort((a, b) => at(a.id) - at(b.id))
  // Today counts as missed only after its window closes.
  const pending = date === now.date && windowState(now, season) !== 'after'
  const until = pending ? addDays(date, -1) : date
  const missing = active.filter((s) => !records.has(s.id))
    .map((s) => ({ s, missed: missedInARow(boards.get(s.id)?.dates ?? [], season.startDate, until, season.skipped) }))
    .sort((a, b) => b.missed - a.missed)
  const count = (p: 'home' | 'mosque') => came.filter((s) => placeOf(records.get(s.id)!.method) === p).length
  const time = (t: Timestamp | null) => {
    if (!t) return '…'
    const l = localTime(t.toDate())
    return `${l.date === date ? '' : `${shortDate(l.date)} `}${toHHMM(l.minutes)}`
  }
  return (
    <>
      <a className="back" href="#/students">الطلاب</a>
      <h1>المتابعة اليومية</h1>
      <div className="day-nav">
        <button disabled={date <= season.startDate} onClick={() => setPicked(addDays(date, -1))}>السابق</button>
        <b>{dayName(date)} <bdi>{shortDate(date)}</bdi></b>
        <button disabled={date >= last} onClick={() => setPicked(addDays(date, 1) === last ? undefined : addDays(date, 1))}>التالي</button>
      </div>
      {season.skipped?.includes(date) ? <p className="hint">هذا اليوم لا يُحسب في المسابقة.</p> : error ? <p className="error" role="alert">{error}</p> : loaded?.date !== date ? <p className="hint" role="status">جارٍ التحميل…</p> : <>
        <p className="places">{(['mosque', 'home'] as const).map((p) => <span key={p}>{PLACE[p]} <b>{count(p)}</b></span>)}</p>
        <section>
          <h2>{pending ? 'لم يسجّلوا بعد' : 'لم يسجّلوا'} <small>{missing.length}</small></h2>
          <ul className="list">
            {missing.map(({ s, missed }) => (
              <li key={s.id}><a href={`#/students/${s.id}`}>
                <span><b>{s.fullName}</b><small>{gradeText(s.grade)}</small></span>
                {missed > 0 && <em className={missed >= 2 ? 'alert' : ''}>غياب {daysText(missed)}</em>}
              </a></li>
            ))}
          </ul>
          {!missing.length && <p className="hint">سجّل جميع الطلاب.</p>}
        </section>
        <section>
          <h2>سجّلوا <small>{came.length}</small></h2>
          <ul className="list">
            {came.map((s) => {
              const r = records.get(s.id)!, place = placeOf(r.method)
              return (
                <li key={s.id}><a href={`#/students/${s.id}`}>
                  <span><b>{s.fullName}</b><small>{[gradeText(s.grade), place && PLACE[place]].filter(Boolean).join(' · ')}</small></span>
                  <em><bdi>{time(r.createdAt)}</bdi></em>
                </a></li>
              )
            })}
          </ul>
          {!came.length && <p className="hint">لا يوجد تسجيل في هذا اليوم.</p>}
        </section>
      </>}
    </>
  )
}
