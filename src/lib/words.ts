import { boxNumber } from './dates'

/** One short verse, hadith or dua per day, shown to the student after recording. */
export const WORDS: { text: string; source: string }[] = [
  { text: '«من صلّى الصبح فهو في ذمّة الله»', source: 'رواه مسلم' },
  { text: '«ركعتا الفجر خيرٌ من الدنيا وما فيها»', source: 'رواه مسلم' },
  { text: '﴿إِنَّ قُرْآنَ الْفَجْرِ كَانَ مَشْهُودًا﴾', source: 'الإسراء 78' },
  { text: '«من صلّى البردين دخل الجنة» (البردان: الفجر والعصر)', source: 'متفق عليه' },
  { text: '«اللهم أعنّي على ذكرك وشكرك وحسن عبادتك»', source: 'رواه أبو داود' },
  { text: '«أحبّ الأعمال إلى الله أدومها وإن قلّ»', source: 'متفق عليه' },
  { text: '﴿رَبِّ اجْعَلْنِي مُقِيمَ الصَّلَاةِ وَمِن ذُرِّيَّتِي﴾', source: 'إبراهيم 40' },
  { text: '«اللهم بارك لأمتي في بكورها»', source: 'رواه أبو داود والترمذي' },
  { text: '﴿حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ﴾', source: 'آل عمران 173' },
  { text: '«اللهم إني أسألك علمًا نافعًا، ورزقًا طيبًا، وعملًا متقبلًا»', source: 'رواه ابن ماجه' },
]
export const wordOf = (date: string, start: string) => WORDS[(boxNumber(date, start) - 1) % WORDS.length]
