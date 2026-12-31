# رجال الفجر — Fajr attendance

Attendance app for the Rijal al-Fajr competition at مسجد صلاح الدين (12/12/2026 to 05/02/2027, 56 days).
Static React app on GitHub Pages; data and logins in Firebase (project `rijal-al-fajr-56`).

**Never commit student data.** This repo is public. `.csv`, `.xlsx` and `.secrets/` are git-ignored.

## Run locally
Needs Node 24+, Java 21+ and the Firebase CLI.

```sh
npm install
npm run emulators              # terminal 1
node scripts/seed.mjs --local  # terminal 2: sample data, login admin / local-admin-1
npm run dev:local
```

`npm test` runs the unit tests and the security-rules tests.

## Deploy
- App: push to `main`. GitHub Actions tests, builds and publishes it.
- Rules: `firebase deploy --only firestore`. This is separate from the app, so do it whenever `firebase/` changes.

## How it works
- `firebase/firestore.rules` is the server: roles, season dates, check-in window, card validity, lock and audit are enforced there.
- `attendance/{season}_{date}_{student}` is the source of truth. The id makes a second check-in on one day impossible.
- `boards/{viewToken}` holds each student's list of dates and always changes in the same commit as the attendance record.
- A student's WhatsApp link (`https://rijalfajr.web.app/#{viewToken}/`) opens a page without a login: the QR and a view-only history.
  Anyone who has the link can see it. Reissuing a card does not change the link; the page then shows the new QR.
  That address is one small forwarding page in `shortlink/`, on Firebase Hosting. Deploy it with `firebase deploy --only hosting`.
- Removing attendance always needs a note. Registrars can cancel only what they recorded today; admins can remove any day.
  Who recorded or cancelled each day is on the student's page, for admins only.
- `contacts` holds phone numbers and is readable by admins only.
- `src/lib/ops.ts` contains every write the app makes.

## Differences from the original spec
GitHub Pages cannot run a server, so Firestore replaces PostgreSQL and Express, and Firebase Auth replaces cookie sessions.
An admin cannot reset someone else's password from the app: stop the old account and create a new one,
or have the project owner do it in the Firebase console.

## Status
Done: login, students, old stamps, scanner, check-in by name (all staff), undo, corrections, card and sticker printing, card reissue, sending the card by WhatsApp, deleting a student (admins only).
Next: offline queue; statistics and leaderboard (the tab is an empty placeholder), export, season lock. Daily backups are in the private repo `rijal-al-fajr-backup`.
