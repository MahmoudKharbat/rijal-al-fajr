import { useState } from 'react'
import { matchesName } from '../lib/arabic'
import { useData } from '../lib/store'
import { gradeText } from '../ui/helpers'

export function Students() {
  const { students, boards } = useData()
  const [q, setQ] = useState('')
  const shown = q.trim() ? students.filter((s) => matchesName(s.fullName, q)) : students
  return (
    <>
      <h1>الطلاب <small>{students.filter((s) => s.active).length}</small></h1>
      <div className="row">
        <a className="btn primary" href="#/students/new">إضافة طالب</a>
        <a className="btn" href="#/students/import">استيراد من ملف</a>
        {students.some((s) => s.active) && <a className="btn" href="#/students/cards">طباعة البطاقات</a>}
      </div>
      {students.length > 0 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم" aria-label="ابحث بالاسم" />}
      {!students.length && <p className="hint">لا يوجد طلاب بعد. أضف طالبًا، أو استورد القائمة من ملف Excel أو CSV.</p>}
      <ul className="list">
        {shown.map((s) => (
          <li key={s.id} className={s.active ? '' : 'off'}>
            <a href={`#/students/${s.id}`}>
              <span><b>{s.fullName}</b><small>{gradeText(s.grade)}{!s.active && ' · غير فعّال'}</small></span>
              <em>{boards.get(s.id)?.dates.length ?? 0}</em>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
