export function errorText(e: unknown): string {
  const code = (e as { code?: string }).code ?? ''
  if (code === 'timeout') return 'الاتصال ضعيف ولم نتأكد من الحفظ. تحقق من البيانات قبل أن تعيد المحاولة.'
  if (!navigator.onLine || /unavailable|network|deadline/.test(code)) return 'لا يوجد اتصال بالإنترنت، ولم يُحفظ شيء. حاول مرة أخرى.'
  if (/permission-denied/.test(code)) return 'رُفضت العملية. قد تكون خارج الوقت المسموح، أو ساعة الهاتف غير مضبوطة، أو ليست من صلاحياتك.'
  if (/invalid-credential|user-not-found|wrong-password|invalid-email/.test(code)) return 'اسم المستخدم أو كلمة المرور غير صحيحة.'
  if (/too-many-requests/.test(code)) return 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.'
  if (/email-already-in-use/.test(code)) return 'اسم المستخدم مستعمل. اختر اسمًا آخر.'
  if (/weak-password|password-does-not-meet/.test(code)) return 'كلمة المرور ضعيفة. استعمل 10 أحرف على الأقل.'
  return 'حدث خطأ ولم تُحفظ العملية. حاول مرة أخرى.'
}
