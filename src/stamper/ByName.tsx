import { useState } from 'react'
import { matchesName } from '../lib/arabic'
import { windowState } from '../lib/dates'
import { useData, useNow } from '../lib/store'
import { gradeText } from '../ui/helpers'
import { useRecorder } from './record'
import { Closed } from './Stamper'

/** For a student who came without the card: find the name and record today. Admins also open older days from here. */
export function ByName() {
  const { students, boards, season, me } = useData()
  const now = useNow()
  const admin = me.role === 'admin'
  const state = windowState(now, season), locked = season.locked && !admin
  const open = state === 'open' && !locked
  const { busy, record, outcome } = useRecorder()
  const [q, setQ] = useState('')
  const active = students.filter((s) => s.active)
  const shown = q.trim() ? active.filter((s) => matchesName(s.fullName, q)) : active
  return (
    <main className="admin with-tabs">
      <h1>ختم بالاسم</h1>
      {open ? <p className="hint">للطالب الذي نسي بطاقته: ابحث عن اسمه واضغط «حضر».</p>
        : <Closed state={locked ? 'locked' : state} opens={season.opensMin} closes={season.closesMin} />}
      {admin && <p className="hint">لإدخال أيام سابقة، اضغط على اسم الطالب.</p>}
      {(open || admin) && <>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم" aria-label="ابحث بالاسم" enterKeyHint="search" />
        {q.trim() && !shown.length && <p className="hint">لا يوجد طالب بهذا الاسم.</p>}
        <ul className="list">
          {shown.map((s) => {
            const dates = boards.get(s.id)?.dates ?? []
            const name = <span><b>{s.fullName}</b><small>{gradeText(s.grade)}{s.grade && ' · '}المجموع {dates.length}</small></span>
            return (
              <li key={s.id} className="by-name">
                {admin ? <a href={`#/stamps/${s.id}`}>{name}</a> : name}
                {dates.includes(now.date) ? <em>مسجّل</em>
                  : open && <button className="primary" disabled={busy} onClick={async () => { if (await record(s, 'manual') === 'ok') setQ('') }}>حضر</button>}
              </li>
            )
          })}
        </ul>
      </>}
      {outcome}
    </main>
  )
}
