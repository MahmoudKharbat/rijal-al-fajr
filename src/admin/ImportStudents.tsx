import { type ChangeEvent, useState } from 'react'
import { normalize } from '../lib/arabic'
import { db } from '../lib/firebase'
import { addStudents } from '../lib/ops'
import { type ParsedStudents, parseTable, readTable } from '../lib/parse-students'
import { useData } from '../lib/store'
import { errorText } from '../ui/errors'
import { leaveTo } from '../ui/helpers'

export function ImportStudents() {
  const { students, actor } = useData()
  const [parsed, setParsed] = useState<ParsedStudents>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setStatus(''); setParsed(undefined)
    try { setParsed(parseTable(await readTable(file), students.map((s) => s.fullName))) }
    catch { setStatus('تعذّرت قراءة الملف. تأكد أنه بصيغة XLSX أو CSV.') }
  }
  async function save() {
    const leave = leaveTo()
    setBusy(true); setStatus('')
    // Rows saved by an earlier, interrupted attempt are already in the list: do not add them twice.
    const have = new Set(students.map((s) => normalize(s.fullName)))
    try { await addStudents(db, actor, parsed!.rows.filter((r) => !have.has(normalize(r.fullName)))); leave('#/students') }
    catch (e) { setStatus(errorText(e)); setBusy(false) }
  }
  return (
    <>
      <a className="back" href="#/students">الطلاب</a>
      <h1>استيراد الطلاب</h1>
      <p className="hint">ملف XLSX أو CSV فيه الأعمدة: الاسم، الصف، الهاتف.</p>
      <label className="btn primary file">اختيار ملف<input type="file" accept=".xlsx,.csv" onChange={pick} /></label>
      {status && <p className="error" role="alert">{status}</p>}
      {parsed && (
        <section>
          <h2>طلاب جدد <small>{parsed.rows.length}</small></h2>
          {parsed.duplicates.length > 0 && <p className="hint">لن يُضافوا لأن الاسم مكرر: {parsed.duplicates.join('، ')}</p>}
          {parsed.skipped > 0 && <p className="hint">أسطر بلا اسم صالح: {parsed.skipped}</p>}
          <div className="scroll"><table>
            <thead><tr><th>الاسم</th><th>الصف</th><th>الهاتف</th></tr></thead>
            <tbody>{parsed.rows.map((r) => <tr key={r.fullName}><td>{r.fullName}</td><td>{r.grade}</td><td><bdi>{r.phone}</bdi></td></tr>)}</tbody>
          </table></div>
          {parsed.rows.length > 0 && <button className="primary" disabled={busy} onClick={save}>{busy ? 'جارٍ الحفظ…' : `إضافة ${parsed.rows.length} طالبًا`}</button>}
        </section>
      )}
    </>
  )
}
