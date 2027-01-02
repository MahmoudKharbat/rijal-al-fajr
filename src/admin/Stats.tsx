import { type PointerEvent, useMemo, useState } from 'react'
import { dayName, shortDate, windowState } from '../lib/dates'
import { gradeText } from '../lib/grades'
import { type Entry, leaderboard, perDay, perGrade, type RankBy } from '../lib/stats'
import { useData, useNow } from '../lib/store'

const TOP = 10
const percent = (x: number) => `${Math.round(x * 100)}%`

/** Everything here is computed from data already loaded for the other screens: no extra database reads. */
export function Stats() {
  const { students, boards, season } = useData()
  const now = useNow(), today = now.date
  const state = windowState(now, season)
  const last = today < season.endDate ? today : season.endDate
  const entries = useMemo<Entry[]>(() => students.filter((s) => s.active)
    .map((s) => ({ id: s.id, name: s.fullName, grade: s.grade, dates: boards.get(s.id)?.dates ?? [] })), [students, boards])
  const days = useMemo(() => perDay(entries, season.startDate, last, season.skipped), [entries, season.startDate, last, season.skipped])
  // Today joins the averages only after check-in closes, so they do not drop every morning.
  const finished = useMemo(() => days.filter((d) => d.date < today || state === 'after'), [days, today, state])
  const grades = useMemo(() => perGrade(entries, finished.map((d) => d.date)), [entries, finished])

  if (!entries.length || !days.length) return <><h1>الإحصائيات والترتيب</h1><p className="hint">ستظهر الإحصائيات عند بدء المسابقة وإضافة الطلاب.</p></>
  const average = finished.length ? finished.reduce((n, d) => n + d.count, 0) / finished.length : 0
  const best = days.reduce((a, b) => (b.count > a.count ? b : a))
  return (
    <>
      <h1>الإحصائيات والترتيب</h1>
      <dl className="tiles">
        {state !== 'off-season' && state !== 'skipped' && <div><dt>حضروا اليوم</dt><dd>{days[days.length - 1].count} <small>من {entries.length}</small></dd></div>}
        <div><dt>المعدل اليومي</dt><dd>{average.toFixed(1).replace('.0', '')} <small>{percent(average / entries.length)}</small></dd></div>
        <div><dt>أعلى حضور</dt><dd>{best.count} {best.count > 0 && <small>{dayName(best.date)} <bdi>{shortDate(best.date)}</bdi></small>}</dd></div>
      </dl>
      <Days days={days} />
      <section>
        <h2>نسبة الحضور حسب الصف</h2>
        <ul className="rates">
          {grades.map((g) => (
            <li key={g.grade}>
              <span>{g.grade || 'بدون صف'} <small>عدد الطلاب {g.students}</small></span><b>{percent(g.rate)}</b>
              <div aria-hidden><i style={{ width: `${g.rate * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      </section>
      <Ranking entries={entries} today={today} grades={grades.map((g) => g.grade)} />
    </>
  )
}

/** One bar per day, first day on the right. Touch, drag or use the arrow keys to read a day. */
function Days({ days }: { days: { date: string; count: number }[] }) {
  const [picked, setPicked] = useState<number>()
  const at = Math.min(picked ?? days.length - 1, days.length - 1), day = days[at]
  const max = Math.max(1, ...days.map((d) => d.count))
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setPicked(Math.max(0, Math.min(days.length - 1, Math.floor(((r.right - e.clientX) / r.width) * days.length))))
  }
  const text = `${dayName(day.date)} ${shortDate(day.date)}: ${day.count}`
  return (
    <section>
      <h2>الحضور كل يوم</h2>
      <p className="reading">{dayName(day.date)} <bdi>{shortDate(day.date)}</bdi> <b>{day.count}</b></p>
      <div className="days" role="slider" tabIndex={0} aria-label="الحضور كل يوم" aria-valuemin={1} aria-valuemax={days.length} aria-valuenow={at + 1} aria-valuetext={text}
        onPointerDown={point} onPointerMove={point}
        onKeyDown={(e) => {
          const step = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key]
          if (step) { e.preventDefault(); setPicked(Math.max(0, Math.min(days.length - 1, at + step))) }
        }}>
        {days.map((d, i) => <span key={d.date} className={i === at ? 'on' : ''}><i style={{ height: `${(d.count / max) * 100}%` }} /></span>)}
      </div>
      <p className="ends" aria-hidden><bdi>{shortDate(days[0].date)}</bdi>{days.length > 1 && <bdi>{shortDate(days[days.length - 1].date)}</bdi>}</p>
      <details>
        <summary>عرض الأرقام</summary>
        <ul className="list numbers">{[...days].reverse().map((d) => <li key={d.date}><span>{dayName(d.date)} <bdi>{shortDate(d.date)}</bdi></span><em>{d.count}</em></li>)}</ul>
      </details>
    </section>
  )
}

function Ranking({ entries, today, grades }: { entries: Entry[]; today: string; grades: string[] }) {
  const { skipped } = useData().season
  const [by, setBy] = useState<RankBy>('total')
  const [grade, setGrade] = useState('*')
  const [all, setAll] = useState(false)
  const rows = useMemo(() => leaderboard(entries.filter((e) => grade === '*' || gradeText(e.grade) === grade), today, by, skipped), [entries, grade, today, by, skipped])
  const shown = all ? rows : rows.slice(0, TOP)
  return (
    <section>
      <h2>ترتيب الطلاب</h2>
      <div className="pair">
        <label>الترتيب حسب
          <select value={by} onChange={(e) => setBy(e.target.value as RankBy)}><option value="total">مجموع الأيام</option><option value="longest">أطول أيام متتالية</option></select>
        </label>
        <label>الصف
          <select value={grade} onChange={(e) => setGrade(e.target.value)}>
            <option value="*">كل الصفوف</option>
            {grades.map((g) => <option key={g} value={g}>{g || 'بدون صف'}</option>)}
          </select>
        </label>
      </div>
      <ul className="list">
        {shown.map((r) => (
          <li key={r.id}><a href={`#/students/${r.id}`}>
            <b className={`rank${r.rank <= 3 && r[by] > 0 ? ' top' : ''}`}>{r.rank}</b>
            <span className="who"><b>{r.name}</b>
              <small>{r.grade && `${gradeText(r.grade)} · `}{by === 'total' ? `أطول متتالية ${r.longest}` : `المجموع ${r.total}`} · {by === 'total' ? 'الآن' : 'متتالية الآن'} {r.current}</small></span>
            <em>{r[by]}</em>
          </a></li>
        ))}
      </ul>
      {!rows.length && <p className="hint">لا يوجد طلاب في هذا الصف.</p>}
      {rows.length > TOP && <button onClick={() => setAll(!all)}>{all ? 'عرض أقل' : `عرض كل الطلاب (${rows.length})`}</button>}
      <p className="hint">عند التساوي {by === 'total' ? 'يتقدّم صاحب أطول أيام متتالية' : 'يتقدّم صاحب المجموع الأعلى'}، ومن تساووا في الاثنين لهم المرتبة نفسها.</p>
    </section>
  )
}
