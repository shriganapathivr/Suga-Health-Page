import { Router } from 'express';
import { db } from '../db.js';
import {
  checkPassword, signInStaff, signInPatient, signOut, staffFromCookie, optionalPatient, createOtp, verifyOtp, COOKIE
} from '../auth.js';
import { limit, limitFailures } from '../lib/limit.js';
import { normalizeIndiaPhone, isValidEmail } from '../lib/rules.js';

const r = Router();
const PORTAL_ROLE = { doctor: 'DOCTOR', pharmacy: 'PHARMACIST', coordinator: 'COORDINATOR' };
const staffOut = (s) => ({ id: s.id, email: s.email, name: s.name, role: s.role, credentials: s.credentials, regNo: s.regNo });

// ---------------------------------------------------------------- Staff: email + password
r.post('/staff/login', limitFailures('staff-login', 10, 15 * 60000), async (req, res) => {
  const role = PORTAL_ROLE[req.body.portal];
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!role) return res.status(400).json({ error: 'Unknown portal.' });
  if (!isValidEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!password) return res.status(400).json({ error: 'Enter your password.' });
  const staff = await db.staff.findUnique({ where: { email } });
  // Same message for unknown email and wrong password, so accounts can't be discovered.
  if (!staff || !staff.active || staff.role !== role || !(await checkPassword(password, staff.passwordHash))) {
    req.failedAttempt();
    return res.status(401).json({ error: 'That email and password do not match.' });
  }
  await signInStaff(res, staff, req.body.remember !== false);
  res.json({ ok: true, staff: staffOut(staff) });
});

for (const [portal, role] of Object.entries(PORTAL_ROLE)) {
  // Answers 'not signed in' with staff: null (not an error), so pages can check quietly.
  r.get(`/staff/${portal}/me`, async (req, res) => {
    const s = await staffFromCookie(req, role);
    res.json({ staff: s ? staffOut(s) : null });
  });
  r.post(`/staff/${portal}/logout`, (_req, res) => { signOut(res, role); res.json({ ok: true }); });
}

// ---------------------------------------------------------------- Patients: mobile number + one-time code
r.post('/patient/otp', limit('otp', 5, 10 * 60000), async (req, res) => {
  const phone = normalizeIndiaPhone(req.body.phone);
  if (!phone.valid) return res.status(400).json({ error: 'Enter your 10-digit mobile number.' });
  await createOtp(phone.digits10);
  res.json({ ok: true });
});

r.post('/patient/verify', limitFailures('otp-verify', 10, 10 * 60000), async (req, res) => {
  const phone = normalizeIndiaPhone(req.body.phone);
  const code = String(req.body.code || '').replace(/\D/g, '');
  if (!phone.valid) return res.status(400).json({ error: 'Enter your 10-digit mobile number.' });
  if (code.length !== 6) return res.status(400).json({ error: 'Enter the 6-digit code.' });
  if (!(await verifyOtp(phone.digits10, code))) { req.failedAttempt(); return res.status(401).json({ error: 'That code is not right. Check it and try again.' }); }
  const patient = await db.patient.upsert({ where: { phone: phone.digits10 }, create: { phone: phone.digits10 }, update: {} });
  await signInPatient(res, patient);
  res.json({ ok: true, user: patientOut(patient) });
});

r.get('/patient/me', optionalPatient, (req, res) => res.json({ user: req.patient ? patientOut(req.patient) : null }));
r.post('/patient/logout', (_req, res) => { signOut(res, 'PATIENT'); res.json({ ok: true }); });

export function patientOut(p) {
  return { id: p.id, name: p.name, phone: p.phone, email: p.email };
}
export { COOKIE };
export default r;
