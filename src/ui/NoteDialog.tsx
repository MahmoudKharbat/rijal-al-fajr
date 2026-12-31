import { type FormEvent, type ReactNode, useState } from 'react'
import { errorText } from './errors'

/** Confirms adding attendance (note optional) or removing it (note required). Stays open with the text if saving fails. */
export function NoteDialog({ label, children, action, danger = false, required = false, onSave, onClose }: {
  label: string; children: ReactNode; action: string; danger?: boolean; required?: boolean
  onSave: (note: string) => Promise<unknown>; onClose: () => void
}) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try { await onSave(note.trim()) } catch (err) { setError(errorText(err)) }
    setBusy(false)
  }
  return (
    <div className="dialog" role="dialog" aria-modal="true" aria-label={label}>
      <form onSubmit={submit}>
        <p>{children}</p>
        <label>{required ? 'ملاحظة (مطلوبة)' : 'ملاحظة (اختياري)'}
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} required={required} autoComplete="off" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className={danger ? 'danger' : 'primary'} disabled={busy || (required && !note.trim())}>{busy ? 'جارٍ الحفظ…' : action}</button>
          <button type="button" disabled={busy} onClick={onClose}>رجوع</button>
        </div>
      </form>
    </div>
  )
}
