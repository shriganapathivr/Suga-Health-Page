import { Router } from 'express';
import { db } from '../db.js';
import { requirePatient, signInPatient } from '../auth.js';
import { publish } from '../events.js';
import { normalizeIndiaPhone, isValidEmail } from '../lib/rules.js';
import * as clinic from '../services/clinic.js';
import { patientOut } from './auth.js';
import { limit } from '../lib/limit.js';

const r = Router();
const send = (res, result) => res.status(result.ok === false ? 400 : 200).json(result);

// Consultation from the User page. A signed-in patient files it under their account.
// Someone not signed in gets an account for their mobile number; they are signed in straight away only when
// the number is new, so nobody can read another person's records by typing their number.
r.post('/consultations', limit('consult', 20, 60 * 60000), async (req, res) => {
  const { area, medicine, answers } = req.body || {};
  if (!answers || typeof answers !== 'object') return res.status(400).json({ ok: false, error: 'Missing answers.' });
  let patient = req.patient;
  let signedIn = !!patient;
  if (!patient) {
    const phone = normalizeIndiaPhone(answers.phone);
    if (!phone.valid) return res.status(400).json({ ok: false, error: phone.error });
    const existing = await db.patient.findUnique({ where: { phone: phone.digits10 } });
    patient = existing || await db.patient.create({ data: { phone: phone.digits10 } });
    if (!existing) { await signInPatient(res, patient); signedIn = true; }
  }
  const result = await clinic.submitConsultation(patient.id, { area, medicine, answers });
  if (result.ok) {
    publish(['patients', 'messages'], patient.id);
    const fresh = await db.patient.findUnique({ where: { id: patient.id } });
    result.user = signedIn ? patientOut(fresh) : null;
    result.needsSignIn = !signedIn;
  }
  send(res, result);
});

r.use(requirePatient);

r.patch('/me', async (req, res) => {
  const data = {};
  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    if (name.length < 2) return res.status(400).json({ ok: false, error: 'Enter your full name.' });
    data.name = name.slice(0, 120);
  }
  if (req.body.email !== undefined) {
    const email = String(req.body.email).trim().toLowerCase();
    if (email && !isValidEmail(email)) return res.status(400).json({ ok: false, error: 'Enter a valid email address.' });
    data.email = email;
  }
  const p = await db.patient.update({ where: { id: req.patient.id }, data });
  res.json({ ok: true, user: patientOut(p) });
});

r.get('/dashboard', async (req, res) => res.json(await clinic.patientDashboard(req.patient.id)));

r.get('/messages', async (req, res) => res.json({ messages: await clinic.patientThread(req.patient.id) }));
r.post('/messages', async (req, res) => {
  const result = await clinic.sendPatientMessage(req.patient, req.body || {});
  if (result.ok) publish('messages', req.patient.id);
  send(res, result);
});

r.post('/orders/:rxId/pay', async (req, res) => {
  const result = await clinic.payOrder(req.patient.id, req.params.rxId);
  if (result.ok) publish(['orders', 'patients', 'prescriptions'], req.patient.id);
  send(res, result);
});

r.delete('/data', async (req, res) => {
  const result = await clinic.clearMyData(req.patient.id);
  publish(['patients', 'messages'], req.patient.id);
  send(res, result);
});

export default r;
