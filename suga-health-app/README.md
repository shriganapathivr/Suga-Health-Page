# suga.health — React + Node.js

One app for the four portals: **Patient (User)**, **Care Coordinator**, **Doctor** and **Pharmacy**.
They share one PostgreSQL database through a Node.js API, so a consultation a patient sends reaches the
coordinator, the doctor and the pharmacy without anyone copying anything.

The screens are the client-approved designs. They are not redrawn: each page's original markup and
stylesheet are carried over (the doctor pages are converted automatically from the approved files),
and screenshots of every converted page are compared pixel by pixel with the approved pages.

```
server/   Node.js API (Express 5, Prisma 7, PostgreSQL)
web/      React 19 app (Vite), one route tree per portal
```

## Run it locally

Needs Node.js 22 or newer. Nothing else: a local PostgreSQL is downloaded with the npm packages.

```bash
npm run setup     # first time: install packages, create the database, add seed data
npm run dev       # PostgreSQL + API (http://localhost:4000) + web app (http://localhost:5173)
npm test          # end-to-end API test of the whole workflow (uses its own throwaway database)
```

### Sign-ins (development seed data)

| Portal | Address | Email | Password |
| --- | --- | --- | --- |
| Doctor | /doctor | doctor@suga.health | Doctor@2026 |
| Pharmacy | /pharmacy | pharmacy@suga.health | Pharmacy@2026 |
| Care coordinator | /coordinator | test.coordinator@suga.health | demo-pass-0000 |
| Patient | / | any 10-digit mobile number | any 6-digit code (`OTP_MODE=demo`) |

Change these before going live: set `SEED_DOCTOR_PASSWORD`, `SEED_PHARMACY_PASSWORD` and
`SEED_COORDINATOR_PASSWORD` before the first seed, or update the accounts afterwards.

## Going live

1. Create a PostgreSQL database and set `DATABASE_URL` in `server/.env`.
2. Set `SESSION_SECRET` to a random string of 32+ characters and `NODE_ENV=production`.
3. `npm --prefix server run migrate` then `npm --prefix server run seed`.
4. `npm run build` then `npm start`: the API also serves the built web app on one port.
5. Still to connect before real patients use it:
   - SMS provider for one-time codes (`OTP_MODE=sms`, see `TODO(sms)` in `server/src/auth.js`)
   - payment gateway (see `TODO(payments)` in `server/src/services/clinic.js`)

## How the data flows

| Step | Who | What changes |
| --- | --- | --- |
| Consultation sent | Patient | Patient account (by mobile number), consultation, coordinator roster row, welcome message |
| Intake checked, "Ready for doctor" | Coordinator | Roster row; "Request info" also messages the patient |
| Prescription sent | Doctor | Prescription + pharmacy order (only the pharmacy's 8 products can be prescribed); roster shows "awaiting payment" |
| Paid | Patient | Prescription paid; roster "paid"; pharmacy can now verify |
| Verified, dispatched, delivered | Pharmacy | Order status; roster, doctor and patient update; delivery creates the follow-up reminders |
| Clear Queue | Pharmacy | Orders in progress are cancelled everywhere; delivered ones stay delivered |

Every open portal updates live (Server-Sent Events) when another portal changes something it shows.

## Security

- Staff passwords are hashed (bcrypt); sessions are signed httpOnly cookies, one per portal.
- Each API only answers its own signed-in role; patients only ever see their own records.
- Someone typing an existing patient's number into a new consultation is not signed in to that account.
- Failed sign-ins are rate limited; requests that change data must be JSON (blocks cross-site form posts).

## Status of the move to React

| Portal | Status |
| --- | --- |
| Doctor (dashboard, requests, patients, prescriptions, messages, sign-in) | Done — pixel-checked against the approved pages |
| Pharmacy (hub, shipping, inventory, privacy, terms, sign-in) | API done; screens next |
| Care Coordinator | API done; screen next |
| Patient (User) site, consultation, dashboard | API done; screens next |

### Regenerating the doctor pages

The doctor pages are generated from the approved HTML in `../suga-health-connected/doctor`:

```bash
npm --prefix web run convert:doctor
```
