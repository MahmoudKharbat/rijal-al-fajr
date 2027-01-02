import { useState } from 'react'
import { dayName, shortDate, toHHMM, windowOf, windowState } from '../lib/dates'
import { db } from '../lib/firebase'
import { homeCheckIn } from '../lib/ops'
import { useNow } from '../lib/store'
import { currentStreak, daysText } from '../lib/streak'
import { wordOf } from '../lib/words'
import type { Board, Season } from '../lib/types'
import { errorText } from './errors'

/** Home mode: the student records today's prayer. Shown only while an admin has it switched on. */
export function HomeCheckIn({ viewToken, board, season }: { viewToken: string; board: Board; season: Season }) {
  const now = useNow()
  const state = windowState(now, season)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!season.homeMode || season.locked || state === 'off-season') return null
  const { opens, closes } = windowOf(now.date, season), word = wordOf(now.date, season.startDate)
  const streak = currentStreak(board.dates, now.date, season.skipped)
  const done = board.dates.includes(now.date)

  async function save() {
    setBusy(true); setError('')
    try { await homeCheckIn(db, viewToken, now.date) } catch (e) { setError(errorText(e)) }
    setBusy(false); setAsking(false)
  }
  return (
    <section className="home">
      <h2>{dayName(now.date)} <bdi>{shortDate(now.date)}</bdi></h2>
      {state === 'skipped' ? <p>هذا اليوم لا يُحسب في المسابقة، ولا يقطع أيامك المتتالية.</p>
        : done ? <>
          <p className="home-done" role="status">✓ تقبّل الله! سُجّلت صلاة الفجر اليوم.</p>
          <p>{streak > 1 ? <>على التوالي: <b>{daysText(streak)}</b>. واصل!</> : 'بداية طيبة! صلِّ الفجر غدًا لتبدأ سلسلة أيام متتالية.'}</p>
          <p className="word">{word.text}<small>{word.source}</small></p>
        </>
        : state === 'open' ? <>
          <p>بعد أن تصلي الفجر في البيت، سجّل صلاتك هنا.</p>
          <button className="primary" onClick={() => { setError(''); setAsking(true) }}>صلّيت الفجر</button>
          {error && <p className="error" role="alert">{error}</p>}
        </>
        : <p>{state === 'before' ? 'لم يبدأ وقت التسجيل بعد.' : 'انتهى وقت التسجيل اليوم.'} التسجيل من <bdi>{toHHMM(opens)}</bdi> حتى <bdi>{toHHMM(closes)}</bdi>.</p>}
      {asking && !done && state === 'open' && (
        <div className="dialog" role="dialog" aria-modal="true" aria-label="تسجيل صلاة الفجر">
          <div>
            <p><b>{board.name}</b>، هل صلّيت الفجر اليوم؟</p>
            <p className="hint">التسجيل أمانة بينك وبين الله.</p>
            <div className="row">
              <button className="primary" disabled={busy} onClick={save}>{busy ? 'جارٍ التسجيل…' : 'نعم، صلّيت'}</button>
              <button disabled={busy} onClick={() => setAsking(false)}>ليس بعد</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
