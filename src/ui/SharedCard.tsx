import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/** Opened by parents from WhatsApp, without a login. It draws the code from the link and reads no data. */
export default function SharedCard({ token }: { token: string }) {
  const valid = /^[\w-]{22,64}$/.test(token)
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (valid) void QRCode.toDataURL(token, { width: 960, margin: 4, errorCorrectionLevel: 'M' }).then(setSrc)
  }, [token, valid])
  return (
    <main className="notice">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
      <h1>مسابقة رجال الفجر</h1>
      {valid ? <>
        {src && <img className="shared-qr" src={src} alt="رمز البطاقة" />}
        <p>أظهر هذا الرمز عند تسجيل الحضور.</p>
        {src && <a className="btn primary" href={src} download="rijal-al-fajr.png">حفظ الصورة</a>}
      </> : <p>الرابط غير صحيح. اطلب من المسؤول إرساله مرة أخرى.</p>}
    </main>
  )
}
