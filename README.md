# رجال الفجر — Fajr attendance

Attendance app for the Rijal al-Fajr competition at مسجد صلاح الدين (12/12/2026 to 05/02/2027, 56 days).
Live at https://rijalfajr.web.app. Static React app on Firebase Hosting; data and logins in Firebase too (project `rijal-al-fajr-56`).

**Never commit student data.** This repo is public. `.csv`, `.xlsx` and `.secrets/` are git-ignored.

## Run locally
Needs Node 24+, Java 21+ and the Firebase CLI.

```sh
npm install
npm run emulators              # terminal 1
node scripts/seed.mjs --local  # terminal 2: sample data; prints the admin login and the students' links
npm run dev:local
```

`npm test` runs the unit tests and the security-rules tests.

## Deploy
- App: push to `main`. GitHub Actions tests, builds and publishes it to Firebase Hosting.
  It needs the repository secret `FIREBASE_SERVICE_ACCOUNT_RIJAL_AL_FAJR_56`: a service-account key with the role Firebase Hosting Admin.
- By hand, if GitHub is down: `npm run build && firebase deploy --only hosting`.
- The first address, mahmoudkharbat.github.io/rijal-al-fajr, only forwards to the new one (`moved/`).
- Hosting is free up to 10 GB of downloads a month. Above that Google disables the site until the next month.
- Rules: `firebase deploy --only firestore`. This is separate from the app, so do it whenever `firebase/` changes.

## Version
Shown on the login page, from `package.json`. Before pushing: `npm version patch --no-git-tag-version` for a fix, `minor` for a new feature.

## How it works
- `firebase/firestore.rules` is the server: roles, season dates, check-in window, card validity, lock and audit are enforced there.
- `attendance/{season}_{date}_{student}` is the source of truth. The id makes a second check-in on one day impossible.
- `boards/{viewToken}` holds each student's list of dates and always changes in the same commit as the attendance record.
- A student's WhatsApp link (`https://rijalfajr.web.app/#{viewToken}/`) opens a page without a login: the QR and a view-only history.
  Anyone who has the link can see it. A card's code cannot be replaced.
- **Home mode** (temporary, for when students cannot reach the mosque): an admin switches it on and off in Settings (`homeMode` on the season).
  While it is on, the student's page has a button that records today's prayer, once, inside the check-in window by the server's clock.
  These records have method `home`, so they can always be told apart. Registrars' screens do not change. Switching it off keeps all records.
  Anyone who has the link can press the button, so it rests on trust; an admin can cancel a day.
- The check-in window is either fixed or follows Fajr and sunrise (`windows` on the season, one entry per day, switched in Settings).
  The times are in `src/lib/prayer.ts`, copied from the mosque's yearly MAWAQIT calendar; no outside service is used.
  After changing them, switch the automatic window off and on in Settings. A day without an entry uses the fixed times.
- An admin can mark exceptional days as not counted in Settings (`skipped` on the season). Nobody can record on them, every screen shows «لا يُحسب»,
  and totals, statistics, absences and streaks pass over them. Records already made on such a day are kept, and count again if the day is restored.
- Admins see whether a day was recorded from home (by the student) or at the mosque (by a registrar, or from the old booklet). Corrections count as neither.
- Students > المتابعة اليومية lists, for any day, who recorded, when and from where, and who has been missing and for how long.
- Removing attendance always needs a note. Registrars can cancel only what they recorded today; admins can remove any day.
  Each day on the student's page shows the latest action (time and username); a tap shows all of them with notes. Admins only.
- `contacts` holds phone numbers and is readable by admins only.
- `src/lib/ops.ts` contains every write the app makes.

## Differences from the original spec
Free static hosting cannot run a server, so Firestore replaces PostgreSQL and Express, and Firebase Auth replaces cookie sessions.
Deleting a registrar blocks and hides the account; the login itself stays in Firebase Auth, so its username cannot be reused.
An admin cannot reset someone else's password from the app: stop the old account and create a new one,
or have the project owner do it in the Firebase console.

## Status
Done: login, students, old stamps, scanner, check-in and cancelling by name (all staff), corrections, card and sticker printing, sending the card by WhatsApp, deleting a student, statistics and leaderboard (admins only).
Next: offline queue; export, season lock. Daily backups are in the private repo `rijal-al-fajr-backup`.
