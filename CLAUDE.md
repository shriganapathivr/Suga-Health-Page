# Suga.health: project handoff for Claude Code

Read this first. It covers what the project is, the rules you must not break, what is finished, and what
to do next. Last updated: 2026-12-13.

## What this is

Suga.health is an Indian online clinic (weight loss, hair loss, sexual health). It has four portals:

| Portal | Who uses it | What they do |
| --- | --- | --- |
| **User (patient)** | Patients | Browse treatments, fill in a consultation, sign in with mobile + OTP, see their dashboard, pay, message the care team |
| **Care Coordinator** | Clinic staff | Check each patient's intake, book calls, handle escalations, mark the patient "ready for doctor" |
| **Doctor** | Doctors | Review ready patients, write prescriptions, message patients, video calls |
| **Pharmacy** | Pharmacist | Verify paid prescriptions against stock, dispatch, deliver, manage inventory |

Workflow: patient sends a consultation → coordinator checks the intake → doctor prescribes →
patient pays → pharmacy verifies, dispatches and delivers → reminders and follow-ups.

## Hard rules (from the project owner; do not break these)

1. **Do not change the UI.** All four portal designs were approved by the client. Do not change layout,
   colours, fonts, spacing, wording, button labels or any visible text. Make buttons and flows *work*
   behind the existing design. If something truly new is needed (for example a login page), build it only
   from the portal's existing CSS classes and styles, and ask the owner first.
2. **JavaScript only:** Node.js + React. Do not use Python for anything, including helper scripts.
3. **Database:** PostgreSQL + Prisma.
4. Never run `prisma migrate reset` or drop data without the owner saying yes.
5. Doctor and Pharmacy log in with **email + password only** (no OTP for now). Patients use mobile + OTP.

## Repository layout

```
separate pages/          The four ORIGINAL client-approved portals, untouched. Treat as read-only reference.
  user-page/             Patient site (plain HTML/CSS/JS)
  coordinator/           Care coordinator (one big index.html, inline script, base64 images)
  DoctorPage/            Doctor portal (dc-lite templates + Component classes)
  pharmacy/              Pharmacy (Tailwind CDN + js/app.js, shipping.js)
suga-health-connected/   Phase 1: the four portals wired together in plain HTML, sharing data via localStorage.
                         Works end to end. It's the visual reference for the React rebuild.
suga-health-app/         Phase 2: the real app. React (web/) + Node.js API (server/) + PostgreSQL.
tools/
  connected-build/       build.js (+ editor-edits.js, fix-edits.js): rebuilds suga-health-connected from
                         "separate pages" and re-applies every edit. shared/ files are hand-written.
  browser-tests/         Playwright checks: react-doctor.js (23 doctor checks), parity.js (pixel diff)
workflow-diagram.html    One-page diagram of the patient → coordinator → doctor → pharmacy workflow
```

Where each original portal came from (each had its own GitHub repo):
- DoctorPage: github.com/shriganapathivr/SugaDoctorPage
- coordinator: github.com/h1312t1909-eng/suga-health-coordinators
- pharmacy: github.com/niranjan251904-web/sugahealthpharmacy
- user-page: github.com/richii-exe/suga.health-user-page

## How to run

Needs Node.js 22+ (Windows was used for development). No separate PostgreSQL install is needed in development.

**Phase 2 app (main work):**
```bash
cd suga-health-app
npm run setup   # first time: installs packages, starts a local PostgreSQL, migrates, seeds
npm run dev     # PostgreSQL (port 54329) + API (http://localhost:4000) + React (http://localhost:5173)
npm test        # 15 end-to-end API tests of the whole workflow (uses a throwaway database suga_test)
```

**Phase 1 connected build (reference):**
```bash
npx http-server suga-health-connected -p 8080 -c-1
# http://localhost:8080/user/  /coordinator/  /doctor/  /pharmacy/
```

Dev sign-ins (seed data only; change before going live):

| Portal | URL (React app) | Email / login | Password |
| --- | --- | --- | --- |
| Doctor | /doctor | doctor@suga.health | Doctor@2026 |
| Pharmacy | /pharmacy | pharmacy@suga.health | Pharmacy@2026 |
| Coordinator | /coordinator | test.coordinator@suga.health | demo-pass-0000 |
| Patient | / | any 10-digit mobile | any 6-digit code (`OTP_MODE=demo`) |

## Phase 2 architecture (suga-health-app)

### Server (`server/`)
- Express 5, Prisma 7 (`prisma-client` generator writes TypeScript to `src/generated/prisma`; Node 22
  runs it through type stripping), `@prisma/adapter-pg`, bcryptjs, jose (JWT), zod. ESM (`type: module`).
- **Dev database:** `embedded-postgres` on port 54329, user/password `suga`. Data is stored in
  `%LOCALAPPDATA%\suga-health\pgdata` (outside OneDrive on purpose). Databases are `suga` (dev),
  `suga_test` (tests) and `suga_parity` (screenshot comparison). `scripts/dev-db.js` starts it.
- **Migrations:** `prisma migrate dev` does not work non-interactively. Edit `prisma/schema.prisma`, then
  run `npm run migrate:new -- <name>` (`scripts/migrate-new.js` diffs the schema, writes the migration,
  deploys it and regenerates the client).
- `src/auth.js`: one httpOnly JWT cookie per portal (`suga_doctor`, `suga_pharmacy`, `suga_coordinator`,
  `suga_patient`). `requireStaff(role)`, `requirePatient`, `optionalPatient`. OTP codes are hashed;
  `OTP_MODE=demo` accepts any 6 digits. `TODO(sms)` marks where the SMS provider goes.
- `src/services/`: `coordinator.js` (roster, intake, bookings, escalations, reminders, tasks, templates),
  `pharmacy.js` (orders, stock check, shipping steps, inventory, sync back to the roster), `clinic.js`
  (consultations, patient dashboard, payment `TODO(payments)`, messages, video links, prescriptions).
- `src/routes/`: `auth.js`, `patient.js`, `staff.js` (`/api/coordinator/*`, `/api/doctor/*`, `/api/pharmacy/*`).
- `src/lib/rules.js`: IST date helpers, phone normalisation, restricted-message terms, the 8 products.
- Live updates use Server-Sent Events: `GET /api/events`, and `publish(topics)` in `src/events.js`.
- Security: any POST/PUT/PATCH/DELETE under `/api` must send `Content-Type: application/json` (otherwise
  415, which blocks cross-site form posts). Failed logins and OTPs are rate limited (`src/lib/limit.js`).
  Typing an existing patient's mobile into a new consultation does **not** sign you in (`needsSignIn`).
- Only the pharmacy's 8 products can be prescribed: Tirzepatide, Orlistat, Minoxidil 5%,
  Minoxidil + Finasteride, Oral Minoxidil, Sildenafil, Tadalafil, Dapoxetine.

### Web (`web/`)
- Vite 8 + React 19 + react-router-dom 7. `/api` is proxied to `API_URL` (default http://localhost:4000).
- `src/App.jsx`: `/doctor/*` is done; the other routes show a temporary "NotYet" placeholder.
- `src/lib/api.js` (fetch wrapper), `src/lib/live.js` (`useLive(topics, reload)`),
  `src/lib/PageStyle.jsx` (`usePageStyle(css)` adds a page's original CSS on mount and removes it on
  unmount, so the four portals' stylesheets never mix).
- **How the doctor portal was ported** (use the same idea for the others):
  - `web/scripts/convert-doctor.js` (`npm run convert:doctor`) converts the approved HTML templates into
    JSX automatically (`src/doctor/pages/*.view.jsx` + `.css` + `.logic.js`). Don't hand-edit generated files;
    change the converter and re-run it.
  - The original Component classes still run, through the `useDC` hook (`src/doctor/dc.js`).
  - `src/doctor/link.js` is an API-backed copy of the old `SugaLink` localStorage layer with the same
    function names, so the original page logic didn't need rewriting.
  - `src/staff/StaffLogin.jsx`: email + password login built from the user site's existing styles.
    Use it for the pharmacy login too (`portal="pharmacy"`).

## Done

**Phase 1, the connected plain-HTML build (`suga-health-connected`):**
- All four portals share data, and the whole workflow works end to end. 42 automated checks pass.
- New Doctor and Pharmacy login pages (email + password), styled like the user site.
- Prescription editor on the doctor dashboard, video calls via Jitsi links, notification bell.
- Fixed from the audit: Dispensing Log link, hard-coded dates, demo data on patient dashboards, a false
  "we emailed you" message, unpaid orders now shown as unpaid in the pharmacy, bell panel font.
- New roster status "awaiting prescription". It is not in the original INTEGRATION.md status list.

**Phase 2, React + Node (`suga-health-app`):**
- The whole API and database for all four portals. 15/15 workflow tests pass.
- Doctor portal fully in React: dashboard, requests, patients, prescriptions, messages and login.
  23/23 browser checks pass. Screenshots match the approved pages to within 0.006% of pixels at 1366px
  and 390px widths.

## To do (in this order)

1. **Pharmacy portal in React.** Pages: hub (`index.html`/`pharmacy.html`), `shipping.html`,
   `inventory.html`, `privacy.html`, `terms.html`, plus `/pharmacy/login` (StaffLogin).
   - The original uses the Tailwind CDN. Compile the same classes with Tailwind 3.4 (already a devDependency)
     into a CSS string and add it with `usePageStyle`. Copy the same `tailwind.config` values.
   - Port `js/app.js`, `shipping.js` and the inline inventory script onto the `/api/pharmacy/*` endpoints.
   - Copy the pharmacy assets into `web/public/pharmacy/`.
2. **Care Coordinator in React.** It's one 1.17 MB page: about 1 MB of base64 images, a 58 KB inline script
   and 20 KB of CSS. It has its own login (coordinator credentials above).
   - Move the base64 images out into files.
   - Port the script onto `/api/coordinator/*`.
   - The "Test events" simulate panel isn't in the API yet. Ask the owner whether to keep it.
3. **User (patient) site in React.** Marketing pages, consultation flow (`consult.js`), dashboard
   (`dashboard.js`), OTP login modal (in `app.js`). The cart can stay client-side.
4. Replace every NotYet placeholder route. Run the pixel check and write browser checks for each portal.
5. **Before real patients use it:** connect an SMS provider for OTP (`TODO(sms)`), connect a payment
   gateway (`TODO(payments)`), set a real `SESSION_SECRET`, change the seed passwords, and host
   PostgreSQL (see suga-health-app/README.md, "Going live").

## Open questions for the client (don't decide these yourself)

- The consultation's area-specific questions, which include nitrate and pregnancy safety questions, are
  switched off (`AREA_QUESTIONS = false` in the user site's consult.js). Should they be turned on?
- The Semaglutide page: Semaglutide is not one of the pharmacy's 8 products. Keep the page or remove it?
- The patient dashboard note "Preview account: … sample data" is approved wording, but it's no longer
  true. It was left unchanged.
- Mobile sign-out: the Pharmacy has no sign-out button on phones, and the Doctor's is only inside the
  notification panel.

## Checking that nothing visual changed

Run `tools/browser-tests/parity.js` (`npm --prefix tools install` first; it needs Microsoft Edge). It takes
a screenshot of the same page in the phase 1 build (port 8080) and in the React app, then reports
the pixel difference. Use a fresh database so both show the same data:
```bash
node suga-health-app/server/scripts/fresh-db.js suga_parity
# start the API on 4001 with DATABASE_URL=.../suga_parity, then:
API_URL=http://localhost:4001 npx vite --port 5174   # in suga-health-app/web
NEW=http://localhost:5174/ node tools/browser-tests/parity.js '[["doctor/","doctor","index","doctor"]]'
```
Anything above a few hundred pixels means a visual change. Find it and fix it before continuing.

## Gotchas

- Express 5 doesn't allow regex route parameters like `:step(a|b)`. Validate the value in the handler.
- React StrictMode mounts components twice. `useDC` copes with this; keep that in mind for new hooks.
- The project folder was on OneDrive. If `mv` fails with "Permission denied", copy and then delete.
- `suga-health-connected` is the reference for how each screen should look and behave. If the React
  version differs from it, the React version is wrong.
