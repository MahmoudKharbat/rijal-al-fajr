import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { matchesName } from '../lib/arabic'
import { windowState } from '../lib/dates'
import { db } from '../lib/firebase'
import { removeAttendance } from '../lib/ops'
import { useData, useNow } from '../lib/store'
import type { Student } from '../lib/types'
import { gradeText } from '../lib/grades'
import { NoteDialog } from '../ui/NoteDialog'
import { useRecorder } from './record'
import { Closed } from './Stamper'

/** Students this person checked in today: a registrar may cancel only these, an admin may cancel any. */
function useMine(uid: string, date: string): Set<string> {
  const [mine, setMine] = useState<Set<string>>(new Set())
  useEffect(() => onSnapshot(query(collection(db, 'attendance'), where('recordedBy', '==', uid), where('date', '==', date)),
    (q) => setMine(new Set(q.docs.map((d) => d.data()).filter((d) => d.method === 'qr' || d.method === 'manual').map((d) => d.studentId as string))),
    () => setMine(new Set())), [uid, date])
  return mine
}

/** For a student who came without the card: find the name and record today, or cancel it. Admins also open older days from here. */
export function ByName() {
  const { students, boards, season, me, actor } = useData()
  const now = useNow()
  const admin = me.role === 'admin'
  const state = windowState(now, season), locked = season.locked && !admin
  const open = state === 'open' && !locked
  const { busy, record, outcome } = useRecorder()
  const mine = useMine(actor.uid, now.date)
  const [q, setQ] = useState('')
  const [asking, setAsking] = useState<{ student: Student; cancel: boolean }>()
  const [message, setMessage] = useState('')
  const isDone = (s: Student) => !!boards.get(s.id)?.dates.includes(now.date)
  const canCancel = (s: Student) => !locked && isDone(s) && (admin || mine.has(s.id))
  // After the window closes a registrar can still cancel a mistake made today.
  const listed = students.filter((s) => s.active && (open || admin || canCancel(s)))
  const shown = q.trim() ? listed.filter((s) => matchesName(s.fullName, q)) : listed

  async function save(note: string) {
    const { student, cancel } = asking!
    if (cancel) {
      await removeAttendance(db, actor, student, now.date, admin ? 'correction' : 'undo', note)
      setMessage(`أُلغي تسجيل ${student.fullName}.`)
    } else {
      const r = await record(student, 'manual', note)
      if (r !== 'ok' && r !== 'duplicate') return // the result screen explained it; the note is kept for another try
    }
    setAsking(undefined); setQ('')
  }
  return (
    <main className="admin with-tabs">
      <h1>ختم بالاسم</h1>
      {open ? <p className="hint">للطالب الذي نسي بطاقته: ابحث عن اسمه واضغط «حضر».</p>
        : <Closed state={locked ? 'locked' : state} opens={season.opensMin} closes={season.closesMin} />}
      {admin && <p className="hint">لإضافة أيام سابقة أو حذفها، اضغط على اسم الطالب.</p>}
      {message && <p className="hint" role="status">{message}</p>}
      {(open || admin || listed.length > 0) && <>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم" aria-label="ابحث بالاسم" enterKeyHint="search" />
        {q.trim() && !shown.length && <p className="hint">لا يوجد طالب بهذا الاسم.</p>}
        <ul className="list">
          {shown.map((s) => {
            const name = <span><b>{s.fullName}</b><small>{gradeText(s.grade)}{s.grade && ' · '}المجموع {boards.get(s.id)?.dates.length ?? 0}</small></span>
            const ask = (cancel: boolean) => { setMessage(''); setAsking({ student: s, cancel }) }
            return (
              <li key={s.id} className="by-name">
                {admin ? <a href={`#/stamps/${s.id}`}>{name}</a> : name}
                {isDone(s) ? <div className="done-today"><em>مسجّل</em>{canCancel(s) && <button onClick={() => ask(true)}>إلغاء</button>}</div>
                  : open && <button className="primary" disabled={busy} onClick={() => ask(false)}>حضر</button>}
              </li>
            )
          })}
        </ul>
      </>}
      {asking && (
        <NoteDialog key={asking.student.id} label={asking.cancel ? 'إلغاء الحضور' : 'تسجيل الحضور'} danger={asking.cancel} required={asking.cancel}
          action={asking.cancel ? 'إلغاء الحضور' : 'تسجيل الحضور'} onSave={save} onClose={() => setAsking(undefined)}>
          {asking.cancel ? 'إلغاء' : 'تسجيل'} حضور <b>{asking.student.fullName}</b> اليوم؟
        </NoteDialog>
      )}
      {outcome}
    </main>
  )
}
