import type { Student } from './types'

/** Phone in the form wa.me needs (country code, digits only), or null if it is not a usable mobile number. */
export function whatsappNumber(phone: string): string | null {
  const ascii = phone.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
  const international = /^\s*[\u200e\u200f\u202a-\u202e]*(\+|00)/.test(ascii)
  let d = ascii.replace(/\D/g, '').replace(/^00/, '')
  if (!international && /^5\d{8}$/.test(d)) d = `0${d}`
  // 056 and 059 are Palestinian networks; the other 05x prefixes are Israeli.
  if (/^05\d{8}$/.test(d)) d = `${/^05[69]/.test(d) ? '970' : '972'}${d.slice(1)}`
  d = d.replace(/^(97[02])0/, '$1')
  if (/^97[02]/.test(d)) return /^97[02]5\d{8}$/.test(d) ? d : null
  return international && /^[1-9]\d{7,14}$/.test(d) ? d : null
}

/** The codes are after '#', so they are never sent to the web server. The ending keeps WhatsApp from trimming a final - or _. */
export const cardLink = (appUrl: string, s: Pick<Student, 'cardToken' | 'viewToken'>) =>
  `${appUrl}#/qr/${s.cardToken}/${s.viewToken}/card`

export function whatsappLink(number: string, name: string, link: string): string {
  const text = `السلام عليكم ورحمة الله\nهذه بطاقة ${name} في مسابقة رجال الفجر.\nافتح الرابط، واحفظ صورة الرمز، وأظهرها عند تسجيل الحضور. وفي الصفحة نفسها سجل الحضور:\n${link}`
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}
