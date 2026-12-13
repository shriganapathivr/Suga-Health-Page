// Sign-in for staff (email + password) and patients (mobile number + one-time code).
// Each portal has its own httpOnly cookie, so one browser can hold several sessions while testing.
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { db } from './db.js';

const secret = new TextEncoder().encode(process.env.SESSION_SECRET || 'dev-only-secret-change-me');
const STAFF_HOURS = 12;
const PATIENT_DAYS = 30;
export const COOKIE = { DOCTOR: 'suga_doctor', PHARMACIST: 'suga_pharmacy', COORDINATOR: 'suga_coordinator', PATIENT: 'suga_patient' };
const prod = process.env.NODE_ENV === 'production';

export const hashPassword = (pw) => bcrypt.hash(pw, 12);
export const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);

async function issue(res, cookie, payload, maxAgeMs) {
  const token = await new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuedAt()
    .setExpirationTime(Math.floor((Date.now() + maxAgeMs) / 1000)).sign(secret);
  res.cookie(cookie, token, { httpOnly: true, sameSite: 'lax', secure: prod, maxAge: maxAgeMs, path: '/' });
}
async function read(req, cookie) {
  const token = req.cookies && req.cookies[cookie];
  if (!token) return null;
  try { return (await jwtVerify(token, secret)).payload; } catch { return null; }
}

export const signInStaff = (res, staff, remember = true) =>
  issue(res, COOKIE[staff.role], { sub: staff.id, role: staff.role }, (remember ? STAFF_HOURS : 8) * 3600000);
export const signInPatient = (res, patient) =>
  issue(res, COOKIE.PATIENT, { sub: patient.id, role: 'PATIENT' }, PATIENT_DAYS * 86400000);
export const signOut = (res, role) => res.clearCookie(COOKIE[role], { path: '/' });

// Middleware: the signed-in staff member of this role, or 401.
export function requireStaff(...roles) {
  return async (req, res, next) => {
    for (const role of roles) {
      const staff = await staffFromCookie(req, role);
      if (staff) { req.staff = staff; return next(); }
    }
    res.status(401).json({ error: 'Please sign in.' });
  };
}
// The active staff member signed in to this role's portal, or null.
export async function staffFromCookie(req, role) {
  const p = await read(req, COOKIE[role]);
  if (!p || p.role !== role) return null;
  const staff = await db.staff.findUnique({ where: { id: p.sub } });
  return staff && staff.active && staff.role === role ? staff : null;
}
export async function optionalPatient(req, _res, next) {
  const p = await read(req, COOKIE.PATIENT);
  if (p && p.role === 'PATIENT') req.patient = await db.patient.findUnique({ where: { id: p.sub } });
  next();
}
export function requirePatient(req, res, next) {
  if (req.patient) return next();
  res.status(401).json({ error: 'Please sign in.' });
}
// Any signed-in staff member (used for the live-update stream).
export async function anyStaff(req, _res, next) {
  for (const role of ['DOCTOR', 'PHARMACIST', 'COORDINATOR']) {
    const p = await read(req, COOKIE[role]);
    if (p && p.role === role) { req.staff = { id: p.sub, role }; break; }
  }
  next();
}

// ---------------------------------------------------------------- One-time codes
export const OTP_TTL_MS = 10 * 60000;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function createOtp(phone) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await db.otpCode.create({ data: { phone, codeHash: sha(phone + ':' + code), expiresAt: new Date(Date.now() + OTP_TTL_MS) } });
  // TODO(sms): send `code` to +91 phone through the SMS provider when OTP_MODE=sms.
  return code;
}
export async function verifyOtp(phone, code) {
  if (process.env.OTP_MODE !== 'sms') return /^\d{6}$/.test(code); // demo: any 6 digits, as the current User page does
  const row = await db.otpCode.findFirst({ where: { phone, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
  if (!row || row.attempts >= 5) return false;
  if (row.codeHash !== sha(phone + ':' + code)) {
    await db.otpCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    return false;
  }
  await db.otpCode.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  return true;
}
