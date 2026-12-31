import { useCallback, useEffect, useRef, useState } from 'react'
import { localTime } from '../lib/dates'
import { db } from '../lib/firebase'
import { checkIn } from '../lib/ops'
import { useData } from '../lib/store'
import type { Student } from '../lib/types'
import { errorText } from '../ui/errors'
import { gradeText } from '../lib/grades'
import { feedback, unlockSound } from './feedback'

type Result = { kind: 'ok' | 'duplicate' | 'error'; title: string; name?: string; detail?: string }

/** Records today's attendance and shows the outcome. Shared by the scanner and the by-name screen. */
export function useRecorder() {
  const { boards, actor } = useData()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>()
  const working = useRef(false)

  useEffect(() => {
    addEventListener('pointerdown', unlockSound)
    return () => removeEventListener('pointerdown', unlockSound)
  }, [])
  useEffect(() => {
    if (!result) return
    const t = setTimeout(() => setResult(undefined), result.kind === 'error' ? 2500 : 1500)
    return () => clearTimeout(t)
  }, [result])

  const show = useCallback((r: Result) => { feedback(r.kind); setResult(r) }, [])

  /** Resolves to 'ok', 'duplicate' or an error code. */
  const record = useCallback(async (s: Student, method: 'qr' | 'manual', note = ''): Promise<string> => {
    if (working.current) return 'busy'
    working.current = true
    setBusy(true)
    try {
      const at = new Date(), { date } = localTime(at)
      const r = await checkIn(db, actor, s, method, date, at, note)
      const total = new Set([...(boards.get(s.id)?.dates ?? []), date]).size
      show({ kind: r, title: r === 'ok' ? 'تم تسجيل الحضور' : 'مسجّل اليوم من قبل', name: s.fullName, detail: `${s.grade ? `${gradeText(s.grade)} · ` : ''}المجموع ${total}` })
      return r
    } catch (e) {
      const code = (e as { code?: string }).code ?? 'unknown'
      show(code === 'timeout'
        ? { kind: 'error', title: 'لم نتأكد من التسجيل', name: s.fullName, detail: 'الاتصال ضعيف. أعد المحاولة، ولن يُحسب الحضور مرتين.' }
        : { kind: 'error', title: 'لم يُسجَّل الحضور', name: s.fullName, detail: errorText(e) })
      return code
    } finally {
      working.current = false
      setBusy(false)
    }
  }, [actor, boards, show])

  const outcome = (
    <>
      {busy && <div className="saving" role="status">جارٍ التسجيل…</div>}
      {result && (
        <button className={`result ${result.kind}`} onClick={() => setResult(undefined)} aria-live="assertive">
          <span className="mark" aria-hidden>{{ ok: '✓', duplicate: '!', error: '✕' }[result.kind]}</span>
          <strong>{result.title}</strong>
          {result.name && <b>{result.name}</b>}
          {result.detail && <span>{result.detail}</span>}
        </button>
      )}
    </>
  )
  return { busy, result, working, show, record, outcome }
}
