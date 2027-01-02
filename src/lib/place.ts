import type { Method } from './types'

export type Place = 'home' | 'mosque'
/** Recorded by the student means home; by a registrar, or from the old booklet, means the mosque. A correction does not say. */
export const placeOf = (m: Method): Place | undefined => (m === 'home' ? 'home' : m === 'correction' ? undefined : 'mosque')
export const PLACE: Record<Place, string> = { home: 'من البيت', mosque: 'في المسجد' }
