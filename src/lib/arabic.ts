/** Makes spelling variants compare equal: أ/إ/آ/ا, ى/ي, ة/ه, diacritics and tatweel. */
export const normalize = (s: string) =>
  s.normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

/** Every typed word must start some word of the name, in any order. */
export function matchesName(name: string, query: string): boolean {
  const words = normalize(name).split(' ')
  return normalize(query).split(' ').every((q) => words.some((w) => w.startsWith(q)))
}
