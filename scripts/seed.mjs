/**
 * One-time setup: creates the owner login, the owner's profile and the season.
 *   node scripts/seed.mjs            production (uses your `firebase login`)
 *   node scripts/seed.mjs --local    emulators, with made-up students
 * The generated production password is written to .secrets/owner.txt and never printed.
 */
import { execFileSync } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, serverTimestamp, writeBatch } from 'firebase/firestore'

const local = process.argv.includes('--local')
const email = 'admin@staff.rijal-al-fajr.invalid'
let config, password

if (local) {
  config = { apiKey: 'demo', projectId: 'demo-fajr' }
  password = 'local-admin-1'
  await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-fajr/accounts', {
    method: 'POST', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: JSON.stringify({ localId: 'owner', email, password }),
  })
} else {
  const src = readFileSync('src/lib/firebase-config.ts', 'utf8')
  const field = (k) => src.match(new RegExp(`${k}: '([^']+)'`))[1]
  config = { projectId: field('projectId'), appId: field('appId'), apiKey: field('apiKey') }
  mkdirSync('.secrets', { recursive: true, mode: 0o700 })
  if (existsSync('.secrets/owner.txt')) {
    password = readFileSync('.secrets/owner.txt', 'utf8').match(/password: (\S+)/)[1]
  } else {
    password = randomBytes(12).toString('base64url')
    const salt = randomBytes(16)
    const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 })
    const file = '.secrets/import.json'
    writeFileSync(file, JSON.stringify({ users: [{
      localId: 'owner', email, passwordHash: hash.toString('base64'), salt: salt.toString('base64'),
    }] }), { mode: 0o600 })
    try {
      execFileSync('firebase', ['auth:import', file, '--hash-algo=STANDARD_SCRYPT', '--mem-cost=16384',
        '--block-size=8', '--parallelization=1', '--dk-len=64', '--project', config.projectId], { stdio: 'inherit' })
    } finally { rmSync(file) }
    writeFileSync('.secrets/owner.txt', `username: admin\npassword: ${password}\n`, { mode: 0o600 })
  }
}

const app = initializeApp(config)
const auth = getAuth(app), db = getFirestore(app)
if (local) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080) }
await signInWithEmailAndPassword(auth, email, password)

if (!(await getDoc(doc(db, 'seasons', '2026'))).exists()) {
  const batch = writeBatch(db)
  const audit = doc(collection(db, 'audit'))
  const token = () => randomBytes(16).toString('base64url')
  batch.set(doc(db, 'seasons', '2026'), {
    name: 'رجال الفجر 2026/2027', startDate: '2026-12-12', endDate: '2027-02-05',
    opensMin: local ? 0 : 300, closesMin: local ? 1439 : 390, utcOffsetMin: 120, locked: false, auditId: audit.id,
  })
  batch.set(doc(db, 'users', 'owner'), { name: 'المسؤول', username: 'admin', role: 'admin', active: true, auditId: audit.id })
  if (local) ['أحمد سامي نور', 'حمزة مصطفى آدم', 'يحيى خالد عيسى'].forEach((fullName, i) => {
    const s = doc(collection(db, 'students')), viewToken = token(), cardToken = token(), grade = String(i + 4)
    batch.set(s, { fullName, grade, active: true, cardToken, oldCards: [], viewToken, auditId: audit.id })
    batch.set(doc(db, 'contacts', s.id), { phone: '', auditId: audit.id })
    batch.set(doc(db, 'boards', viewToken), { studentId: s.id, name: fullName, grade, cardToken, dates: [], lastDate: '', auditId: audit.id })
  })
  batch.set(audit, {
    actor: 'owner', actorName: 'المسؤول', action: 'setup', entity: 'seasons/2026',
    before: null, after: null, reason: '', createdAt: serverTimestamp(),
  })
  await batch.commit()
  console.log('Season and owner profile created.')
} else console.log('Already set up; nothing changed.')
if (local) {
  console.log('Staff:   http://localhost:5173/   admin / local-admin-1\nStudents:')
  for (const b of (await getDocs(collection(db, 'boards'))).docs) console.log(`  http://localhost:5173/#${b.id}/   ${b.data().name}`)
}
process.exit(0)
