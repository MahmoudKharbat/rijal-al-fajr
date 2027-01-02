export type Role = 'admin' | 'stamper'
export type Method = 'qr' | 'manual' | 'import' | 'correction' | 'home'

export interface Season {
  name: string; startDate: string; endDate: string
  opensMin: number; closesMin: number; utcOffsetMin: number; locked: boolean
  /** Temporary: students record the prayer from their own page. Missing means off. */
  homeMode?: boolean
  /** Opening and closing minute per day ('20270102'), when the window follows Fajr and sunrise. Empty or missing: opensMin to closesMin. */
  windows?: Record<string, number[]>
  /** Exceptional days that are not counted: nobody can record them, and totals, streaks and statistics pass over them. */
  skipped?: string[]
}
export interface Student {
  id: string; fullName: string; grade: string; active: boolean
  cardToken: string; /** Codes cancelled while cards could still be replaced. */ oldCards: string[]; viewToken: string
}
export interface Board { studentId: string; name: string; grade: string; dates: string[]; lastDate: string; auditId: string; cardToken?: string }
export interface Staff { id: string; name: string; username: string; role: Role; active: boolean; /** Hidden from the list; kept so the days they recorded still show who did it. */ deleted?: boolean }
export interface Actor { uid: string; name: string }
