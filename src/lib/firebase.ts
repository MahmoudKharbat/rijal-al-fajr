import { deleteApp, initializeApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, inMemoryPersistence, setPersistence } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { firebaseConfig } from './firebase-config'

const local = import.meta.env.VITE_EMULATOR === '1'
const config = local ? { apiKey: 'demo', projectId: 'demo-fajr' } : firebaseConfig

const app = initializeApp(config)
export const auth = getAuth(app)
export const db = getFirestore(app)
if (local) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

/** Firebase Auth needs an email; staff only ever see the username. */
export const loginEmail = (username: string) => `${username.trim().toLowerCase()}@staff.rijal-al-fajr.invalid`

/**
 * Creates a login without signing the admin out, then runs `save` to store the role.
 * If saving fails the login is removed again. A login without a role has no access at all.
 */
export async function createLogin(username: string, password: string, save: (uid: string) => Promise<void>) {
  const second = initializeApp(config, `create-${Date.now()}`)
  try {
    const a = getAuth(second)
    if (local) connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true })
    await setPersistence(a, inMemoryPersistence)
    const { user } = await createUserWithEmailAndPassword(a, loginEmail(username), password)
    try { await save(user.uid) } catch (e) { await user.delete(); throw e }
  } finally {
    await deleteApp(second)
  }
}
