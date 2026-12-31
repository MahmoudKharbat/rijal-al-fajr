export const GRADES = ['روضة', 'بستان', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر']

/** The list entry for a saved grade ('4', '٤' and 'الصف الرابع' all mean 'الرابع'), or undefined for a typed one. */
export function knownGrade(g: string): string | undefined {
  const v = g.trim().replace(/^(الصف|صف)\s+/, '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
  return /^([1-9]|1[0-2])$/.test(v) ? GRADES[Number(v) + 1] : GRADES.find((x) => x === v)
}

export function gradeText(g: string): string {
  const known = knownGrade(g)
  if (known) return known.startsWith('ال') ? `الصف ${known}` : known
  return !g || g.includes('صف') ? g : `الصف ${g}`
}
