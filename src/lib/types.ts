export type Role = 'admin' | 'stamper'
export type Method = 'qr' | 'manual' | 'import' | 'correction'

export interface Season {
  name: string; startDate: string; endDate: string
  opensMin: number; closesMin: number; utcOffsetMin: number; locked: boolean
}
export interface Student {
  id: string; fullName: string; grade: string; active: boolean
  cardToken: string; /** Codes cancelled while cards could still be replaced. */ oldCards: string[]; viewToken: string
}
export interface Board { studentId: string; name: string; grade: string; dates: string[]; lastDate: string; auditId: string; cardToken?: string }
export interface Staff { id: string; name: string; username: string; role: Role; active: boolean; /** Hidden from the list; kept so the days they recorded still show who did it. */ deleted?: boolean }
export interface Actor { uid: string; name: string }
