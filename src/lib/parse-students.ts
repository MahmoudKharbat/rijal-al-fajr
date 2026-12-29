import Papa from 'papaparse'
import { normalize } from './arabic'
import type { StudentInput } from './ops'

export interface ParsedStudents { rows: StudentInput[]; duplicates: string[]; skipped: number }

const COLUMNS: Record<keyof StudentInput, string[]> = {
  fullName: ['الاسم', 'اسم', 'name'],
  grade: ['الصف', 'صف', 'grade', 'class'],
  phone: ['الهاتف', 'هاتف', 'رقم', 'جوال', 'phone'],
}

/** Excel drops the leading zero of 05xxxxxxxx when the cell is a number. */
const cleanPhone = (v: string) => (/^5\d{8}$/.test(v) ? `0${v}` : v)

export function parseTable(table: unknown[][], existingNames: string[]): ParsedStudents {
  const cells = table.map((r) => r.map((c) => String(c ?? '').replace(/\s+/g, ' ').trim()))
  const find = (header: string[], keys: string[]) =>
    header.findIndex((h) => keys.some((k) => normalize(h).includes(normalize(k))))

  const header = (cells[0] ?? [])
  const nameCol = find(header, COLUMNS.fullName)
  const hasHeader = nameCol >= 0
  const col = hasHeader
    ? { fullName: nameCol, grade: find(header, COLUMNS.grade), phone: find(header, COLUMNS.phone) }
    : { fullName: 0, grade: 1, phone: 2 }

  const seen = new Set(existingNames.map(normalize))
  const out: ParsedStudents = { rows: [], duplicates: [], skipped: 0 }
  for (const r of hasHeader ? cells.slice(1) : cells) {
    if (r.every((c) => !c)) continue
    const fullName = r[col.fullName] ?? ''
    if (!fullName || fullName.length > 100) { out.skipped++; continue }
    if (seen.has(normalize(fullName))) { out.duplicates.push(fullName); continue }
    seen.add(normalize(fullName))
    out.rows.push({
      fullName,
      grade: (r[col.grade] ?? '').slice(0, 40),
      phone: cleanPhone(r[col.phone] ?? '').slice(0, 30),
    })
  }
  return out
}

export function decodeCsv(bytes: ArrayBuffer): unknown[][] {
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch { text = new TextDecoder('windows-1256').decode(bytes) } // Arabic Excel on Windows
  return Papa.parse<string[]>(text, { skipEmptyLines: true }).data
}

export async function readTable(file: File): Promise<unknown[][]> {
  if (/\.csv$/i.test(file.name)) return decodeCsv(await file.arrayBuffer())
  const { readSheet } = await import('read-excel-file/browser')
  return readSheet(file)
}
