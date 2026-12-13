// What links the portals: a patient's consultation reaches the coordinator, ready patients reach the doctor,
// the doctor's prescription reaches the pharmacy, and everyone sees the same order and messages.
// Ported from shared/suga-link.js.
import crypto from 'node:crypto';
import { db, nextNumber } from '../db.js';
import {
  TRACK, CONCERN, CONCERN_OF_TRACK, CONCERN_DEFAULT, AREA_OF_CONCERN, REVIEWED, DISPATCHED, RX, WELCOME, MAX_FILE,
  rxLine, defaultMed, initials, plainName, normalizeIndiaPhone, last10, clockIST
} from '../lib/rules.js';
import { addTimeline } from './coordinator.js';
import { buildOrder } from './pharmacy.js';

const fail = (error) => ({ ok: false, error });
const dateGB = (d, opts = { day: '2-digit', month: 'short', year: 'numeric' }) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', ...opts });

// ---------------------------------------------------------------- Patient submits a consultation
export async function submitConsultation(patientId, { area, medicine = '', answers }) {
  if (!TRACK[area]) return fail('Choose a treatment area.');
  const name = String(answers?.about?.name || '').trim();
  if (name.length < 2) return fail('Enter your full name.');
  return db.$transaction(async (tx) => {
    const n = await nextNumber(tx, 'consultation', 1001 + Math.floor(Math.random() * 8000));
    const id = `C-${n}`;
    const c = await tx.consultation.create({ data: { id, patientId, area, medicine: String(medicine || ''), answers } });
    const phone = normalizeIndiaPhone(answers.phone);
    const rec = await tx.carePatient.create({ data: {
      consultationId: id, rxId: 'RX-1' + String(n), name, phone: phone.valid ? phone.formatted : '', cond: TRACK[area],
      consentRecorded: true, questionnaireComplete: true, intakeNote: 'Submitted online by the patient.'
    } });
    await addTimeline(tx, rec.id, 'patient_added', `Added ${name} (${TRACK[area]}) to Care Roster.`);
    await addTimeline(tx, rec.id, 'new_intake', `New intake submitted by ${name} (${TRACK[area]}).`, 'Patient');
    // First consultation: the care team's welcome message starts the patient's thread.
    if (!(await tx.message.count({ where: { patientId } }))) {
      await tx.message.create({ data: { patientId, sender: 'CARE_TEAM', senderName: 'Care team', text: WELCOME, readByPatient: false } });
    }
    await tx.patient.update({ where: { id: patientId }, data: {
      name, ...(answers.email ? { email: String(answers.email).trim().toLowerCase() } : {})
    } });
    return { ok: true, consultation: consultationOut(c) };
  });
}

// ---------------------------------------------------------------- Patient dashboard
function consultationOut(c) {
  return { id: c.id, area: c.area, medicine: c.medicine, date: dateGB(c.createdAt), answers: c.answers };
}
function consultStatus(c) {
  const rec = c.carePatient;
  if (rec && rec.prescriptions && rec.prescriptions.some((p) => p.status === 'sent')) return { text: 'Approved', cls: 'is-ok' };
  if (rec && rec.intakeStatus === 'info_requested') return { text: 'More info needed', cls: 'is-review' };
  return { text: 'Under review', cls: 'is-review' };
}
const ORDER_LABEL = { stock_checking: 'Being prepared', ready_for_shipping: 'Packed', in_transit: 'Shipped', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' };

export async function patientDashboard(patientId) {
  const consults = await db.consultation.findMany({
    where: { patientId }, orderBy: { createdAt: 'desc' },
    include: { carePatient: { include: { prescriptions: { include: { order: true } } } } }
  });
  const orders = [];
  for (const c of consults) {
    for (const rx of (c.carePatient?.prescriptions || [])) {
      if (rx.status !== 'sent' || !rx.order) continue;
      const st = rx.order.status;
      const cancelled = st === 'cancelled';
      orders.push({
        rxId: rx.id, id: rx.order.id, area: c.area, itemsText: (rx.meds || []).map((m) => m.n).join(', '), total: rx.order.totalAmount,
        delivered: st === 'delivered', date: dateGB(rx.sentAt), sentAt: rx.sentAt,
        status: cancelled ? 'Cancelled' : (st === 'new' || !REVIEWED.includes(st) ? (rx.paid ? 'Paid' : 'Awaiting payment') : ORDER_LABEL[st]),
        canPay: !rx.paid && !cancelled
      });
    }
  }
  orders.sort((a, b) => b.sentAt - a.sentAt);
  return {
    consultations: consults.map((c) => ({ ...consultationOut(c), status: consultStatus(c) })),
    orders: orders.map(({ sentAt, ...o }) => o)
  };
}

export async function payOrder(patientId, rxId) {
  const rx = await db.prescription.findUnique({ where: { id: rxId }, include: { order: true, carePatient: { include: { consultation: true } } } });
  if (!rx || rx.carePatient?.consultation?.patientId !== patientId) return fail('Order not found.');
  if (rx.paid) return fail('This order is already paid.');
  if (!rx.order || rx.order.status === 'cancelled') return fail('This order was cancelled.');
  // TODO(payments): confirm the payment with the payment gateway before marking it paid.
  await db.$transaction(async (tx) => {
    await tx.prescription.update({ where: { id: rxId }, data: { paid: true, paidAt: new Date() } });
    const p = rx.carePatient;
    if (p && p.orderStatus === 'awaiting_payment') {
      await tx.carePatient.update({ where: { id: p.id }, data: { orderStatus: 'paid' } });
      await addTimeline(tx, p.id, 'order_paid', `Payment received for order ${rx.order.id}.`, 'Patient');
    }
  });
  return { ok: true };
}

// Deletes this account's consultations, messages and cart-free data ("Clear my data" on the dashboard).
export async function clearMyData(patientId) {
  await db.$transaction([
    db.message.deleteMany({ where: { patientId } }),
    db.consultation.deleteMany({ where: { patientId } })
  ]);
  return { ok: true };
}

// ---------------------------------------------------------------- Messages
function messageOut(m, viewer) {
  const mine = viewer === 'patient' ? m.sender === 'PATIENT' : m.sender === 'DOCTOR';
  return { id: m.id, sender: m.sender, who: m.senderName, me: mine, text: m.text, file: m.file || null, link: m.link || '',
    time: clockIST(m.createdAt), at: m.createdAt.getTime() };
}
export async function patientThread(patientId) {
  const rows = await db.message.findMany({ where: { patientId }, orderBy: { createdAt: 'asc' } });
  await db.message.updateMany({ where: { patientId, readByPatient: false }, data: { readByPatient: true } });
  return rows.length ? rows.map((m) => messageOut(m, 'patient')) : [{ id: 'welcome', who: 'Care team', me: false, text: WELCOME, time: '', file: null, link: '' }];
}
function checkFile(file) {
  if (!file) return null;
  const size = Number(file.size) || 0;
  if (size > MAX_FILE || String(file.data || '').length > MAX_FILE * 1.4) return `Files up to 1.5 MB can be sent for now. This one is ${(size / 1048576).toFixed(1)} MB.`;
  if (!/^data:[\w.+-]+\/[\w.+-]+;base64,/.test(String(file.data || ''))) return 'That file could not be read.';
  return null;
}
export async function sendPatientMessage(patient, { text, file }) {
  const t = String(text || '').trim();
  if (!t && !file) return fail('Type a message.');
  const bad = checkFile(file);
  if (bad) return fail(bad);
  const m = await db.message.create({ data: {
    patientId: patient.id, sender: 'PATIENT', senderName: plainName(patient.name) || 'Patient', text: t, readByPatient: true,
    file: file ? { name: String(file.name).slice(0, 200), size: Number(file.size), type: String(file.type || ''), data: file.data } : undefined
  } });
  return { ok: true, message: messageOut(m, 'patient') };
}
export async function sendDoctorMessage(doctor, patientId, { text, file, link }) {
  const t = String(text || '').trim();
  if (!t && !file && !link) return fail('Type a message.');
  const bad = checkFile(file);
  if (bad) return fail(bad);
  if (!(await db.patient.findUnique({ where: { id: patientId } }))) return fail('Patient not found.');
  const m = await db.message.create({ data: {
    patientId, sender: 'DOCTOR', senderName: doctor.name, text: t, link: link || '', readByDoctor: true,
    file: file ? { name: String(file.name).slice(0, 200), size: Number(file.size), type: String(file.type || ''), data: file.data } : undefined
  } });
  return { ok: true, message: messageOut(m, 'doctor') };
}

// Doctor's Messages page: one live conversation per patient account, newest first.
export async function doctorConversations() {
  const patients = await db.patient.findMany({
    where: { consultations: { some: {} } },
    include: {
      consultations: { orderBy: { createdAt: 'desc' }, include: { carePatient: true } },
      messages: { orderBy: { createdAt: 'asc' } }
    }
  });
  const list = patients.map((p) => {
    const c = p.consultations[0];
    const name = plainName(p.name) || c.answers?.about?.name || 'Patient';
    let unread = 0;
    for (let j = p.messages.length - 1; j >= 0 && p.messages[j].sender === 'PATIENT'; j--) unread++;
    const ready = p.consultations.find((x) => x.carePatient && x.carePatient.intakeStatus === 'ready_for_doctor');
    const last = p.messages[p.messages.length - 1];
    return {
      id: 'cu_' + p.id, live: true, owner: p.id, key: ready ? 'u_' + ready.carePatient.id : name,
      n: name, i: initials(name), pid: c.id, c: CONCERN[c.area] || c.area, time: 'Today', unread, seen: 'Active now',
      lastAt: last ? last.createdAt.getTime() : c.createdAt.getTime(),
      thread: (p.messages.length ? p.messages : [{ sender: 'CARE_TEAM', senderName: 'Care team', text: WELCOME, createdAt: c.createdAt }]).map((m) => ({
        d: m.sender !== 'PATIENT', text: m.text, time: clockIST(m.createdAt), file: m.file || null, link: m.link || '',
        who: m.sender === 'PATIENT' ? name.split(' ')[0] : (m.sender === 'DOCTOR' ? 'You' : (m.senderName || 'Care team'))
      }))
    };
  });
  return list.sort((a, b) => b.lastAt - a.lastAt);
}
export async function markThreadRead(patientId) {
  await db.message.updateMany({ where: { patientId, readByDoctor: false }, data: { readByDoctor: true } });
  return { ok: true };
}

// Video consult: a private room link, sent to the patient in their messages.
export async function startVideo(doctor, carePatientId, roomUrl) {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let url = String(roomUrl || '');
  if (!/^https:\/\/meet\.jit\.si\/SugaHealth-[a-z2-9]{12}$/.test(url)) {
    let id = '';
    for (let i = 0; i < 12; i++) id += chars[crypto.randomInt(chars.length)];
    url = 'https://meet.jit.si/SugaHealth-' + id;
  }
  const rec = carePatientId ? await db.carePatient.findUnique({ where: { id: carePatientId }, include: { consultation: true } }) : null;
  if (rec && rec.consultation) {
    await sendDoctorMessage(doctor, rec.consultation.patientId, { text: 'Your doctor has started a video consultation. Join the call here:', link: url });
  }
  return { ok: true, url, patientAccountId: rec?.consultation?.patientId || null };
}

// ---------------------------------------------------------------- Doctor: patients ready for review
function fromConsult(c, rec, rx) {
  const a = c.answers || {};
  const algs = (a.allergies || []).map((x) => (/^no known allergies$/i.test(x) ? 'None reported' : x));
  const meds = (a.medications || []).filter((x) => x !== 'None');
  const bmi = String(a.body?.bmi || '').split(' ')[0];
  const metric = a.body?.units === 'metric';
  return {
    id: 'u_' + rec.id, name: a.about?.name || rec.name, initials: initials(a.about?.name || rec.name), age: a.about?.age, sex: a.about?.sex,
    city: a.address?.city || '—', pid: c.id, concern: CONCERN[c.area] || c.area, time: dateGB(c.createdAt), status: 'new',
    rxId: rec.rxId,
    height: a.body?.height ? (metric ? a.body.height + ' cm' : a.body.height) : '—',
    weight: a.body?.weight ? a.body.weight + (metric ? ' kg' : ' lb') : '—',
    bmi: bmi || '—',
    answers: [
      { q: 'Medical conditions', a: (a.conditions || []).join(', ') || 'None' },
      { q: 'Surgical history', a: a.surgical || 'None' },
      { q: 'Family history', a: (a.family || []).join(', ') || 'None' },
      { q: 'Notes from the patient', a: a.notes || 'None' }
    ],
    allergies: algs.length ? algs : ['None reported'],
    meds: meds.length ? meds.map((m) => ({ n: m, d: 'Reported by the patient' })) : [{ n: 'No current medicines', d: 'Patient confirmed' }],
    photos: [], photoNote: 'No files uploaded',
    diagnosis: '—', rx: [rxLine(defaultMed(c.area, c.medicine))], notes: '',
    coordId: rec.id, consultId: c.id, owner: c.patientId, phone: a.phone || '',
    address: a.address?.line ? [a.address.line, a.address.city, a.address.state, a.address.pin].filter(Boolean).join(', ') : '',
    sent: rx?.status === 'sent', sentAt: rx?.sentAt ? rx.sentAt.getTime() : null
  };
}
function fromRoster(rec, rx) {
  const concern = CONCERN_OF_TRACK[rec.cond] || rec.cond;
  return {
    id: 'c_' + rec.id, name: rec.name, initials: initials(rec.name), age: '—', sex: '—', city: '—',
    pid: rec.id, concern, time: dateGB(rec.createdAt, { day: '2-digit', month: 'short' }), status: 'new', rxId: rec.rxId,
    height: '—', weight: '—', bmi: '—',
    answers: [{ q: 'Intake', a: rec.intakeNote || 'Checked by the care coordinator' }, { q: 'Coordinator note', a: rec.note || 'None' }],
    allergies: ['Not recorded'], meds: [{ n: 'Not recorded', d: 'Ask the patient before prescribing' }],
    photos: [], photoNote: 'No files uploaded', diagnosis: '—', rx: [rxLine(CONCERN_DEFAULT[concern] || 'MED-TRZ-01')], notes: '',
    coordId: rec.id, consultId: '', phone: rec.phone || '', address: '',
    sent: rx?.status === 'sent', sentAt: rx?.sentAt ? rx.sentAt.getTime() : null
  };
}
export async function readyPatients() {
  const recs = await db.carePatient.findMany({
    where: { archived: false, intakeStatus: 'ready_for_doctor' }, orderBy: { updatedAt: 'desc' },
    include: { consultation: true, prescriptions: true, bookings: { where: { status: { not: 'cancelled' } }, orderBy: { date: 'asc' }, take: 1 } }
  });
  return recs.map((rec) => {
    const rx = rec.prescriptions.find((p) => p.id === rec.rxId);
    const p = rec.consultation ? fromConsult(rec.consultation, rec, rx) : fromRoster(rec, rx);
    // The doctor's saved draft (diagnosis, medicines, notes) replaces the defaults.
    if (rx && rx.status === 'draft') Object.assign(p, { diagnosis: rx.diagnosis || p.diagnosis, notes: rx.notes, rx: rx.meds.length ? rx.meds : p.rx });
    if (rx && rx.status === 'sent') Object.assign(p, { diagnosis: rx.diagnosis || p.diagnosis, notes: rx.notes, rx: rx.meds });
    const b = rec.bookings[0];
    p.slot = b ? { date: b.date, slotIST: b.slotIST } : null;
    return p;
  });
}

// The prescription editor's medicine list: the pharmacy's products, with live stock.
export async function prescribableProducts() {
  const inv = await db.product.findMany({ orderBy: { sort: 'asc' } });
  return inv.filter((m) => RX[m.id]).map((m) => ({
    id: m.id, n: RX[m.id].n + (m.listed && m.currentStock > 0 ? '' : ' (out of stock)'), category: m.category, stock: m.listed ? m.currentStock : 0
  }));
}

function cleanMeds(rx) {
  if (!Array.isArray(rx) || !rx.length) return null;
  const out = [];
  for (const m of rx) {
    if (!m || !RX[m.med]) return null; // only the pharmacy's products can be prescribed
    out.push({ med: m.med, n: RX[m.med].n, dose: String(m.dose || '').slice(0, 80), freq: String(m.freq || '').slice(0, 120),
      dur: String(m.dur || '').slice(0, 60), qty: String(m.qty || '1').slice(0, 40) });
  }
  return out;
}
// Saves the doctor's work in progress for a ready patient.
export async function saveDraft(doctor, carePatientId, { diagnosis, notes, rx }) {
  const rec = await db.carePatient.findUnique({ where: { id: carePatientId } });
  if (!rec) return fail('Patient not found.');
  const existing = await db.prescription.findUnique({ where: { id: rec.rxId } });
  if (existing && existing.status === 'sent') return fail('This prescription was already sent.');
  const meds = rx ? cleanMeds(rx) : null;
  if (rx && !meds) return fail('Choose medicines from the pharmacy list.');
  const data = { diagnosis: String(diagnosis ?? existing?.diagnosis ?? ''), notes: String(notes ?? existing?.notes ?? ''), meds: meds || existing?.meds || [], doctorId: doctor.id };
  await db.prescription.upsert({ where: { id: rec.rxId }, create: { id: rec.rxId, carePatientId: rec.id, consultationId: rec.consultationId || '', ...data }, update: data });
  return { ok: true };
}

function toItem(rx, med) {
  const qty = parseInt(rx.qty, 10) || 1;
  return {
    medId: med.id, name: med.genericName, genericName: med.genericName, selectedBrand: med.brandExamples[0], brandExamples: med.brandExamples,
    dosage: [rx.dose, rx.freq, rx.dur, 'Prescribed: ' + rx.qty].join(' · '), qty, unit: med.unit, duration: rx.dur,
    batchAssigned: med.batchNumber, stockVerified: false, requiresColdChain: med.isColdChain, category: med.category, price: med.price * qty
  };
}

// Doctor sends the prescription: the pharmacy gets an order, the coordinator's roster moves to "awaiting payment".
// `sample` is used for the doctor's sample requests, which have no roster record yet.
export async function sendPrescription(doctor, { carePatientId, sample, diagnosis, notes, rx }) {
  const meds = cleanMeds(rx);
  if (!meds) return fail('Choose medicines from the pharmacy list.');
  return db.$transaction(async (tx) => {
    let rec = carePatientId ? await tx.carePatient.findUnique({ where: { id: carePatientId }, include: { consultation: true } }) : null;
    if (!rec && sample) {
      const name = String(sample.name || '').trim();
      if (!name) return fail('Patient not found.');
      const rxId = /^RX-\d{3,6}$/.test(sample.rxId || '') ? sample.rxId : 'RX-S' + (await nextNumber(tx, 'sampleRx', 100));
      rec = await tx.carePatient.findUnique({ where: { rxId }, include: { consultation: true } });
      if (!rec) {
        rec = await tx.carePatient.create({ data: {
          rxId, name, isSample: true, cond: TRACK[AREA_OF_CONCERN[sample.concern]] || 'Weight Loss', intakeStatus: 'pending_review'
        }, include: { consultation: true } });
      }
    }
    if (!rec) return fail('Patient not found.');
    const existing = await tx.prescription.findUnique({ where: { id: rec.rxId }, include: { order: true } });
    if (existing && existing.status === 'sent') return { ok: true, already: true, orderId: existing.order?.id || '' };

    const products = await tx.product.findMany({ where: { id: { in: meds.map((m) => m.med) } } });
    const items = meds.map((m) => toItem(m, products.find((p) => p.id === m.med)));
    if (items.some((i, k) => !products.find((p) => p.id === meds[k].med))) return fail('A prescribed medicine is not in the pharmacy catalogue.');

    const a = rec.consultation?.answers || {};
    const age = a.about?.age || sample?.age || '';
    const sex = a.about?.sex || sample?.sex || '';
    const allergies = (a.allergies || []).filter((x) => !/^no known allergies$/i.test(x));
    const requiresPayment = !!rec.consultation;
    const data = {
      carePatientId: rec.id, consultationId: rec.consultationId || '', doctorId: doctor.id, status: 'sent', diagnosis: String(diagnosis || ''),
      notes: String(notes || ''), meds, requiresPayment, sentAt: new Date(),
      patient: { n: rec.name, i: initials(rec.name), age, sex, pid: rec.consultationId || sample?.pid || rec.id }
    };
    await tx.prescription.upsert({ where: { id: rec.rxId }, create: { id: rec.rxId, ...data }, update: data });
    const order = await buildOrder(tx, {
      rxId: rec.rxId, prescriptionId: rec.rxId,
      patient: {
        id: rec.consultationId || sample?.pid || rec.id, name: rec.name, age: age || 30, gender: sex || 'Female', city: a.address?.city || sample?.city || '—',
        phone: a.phone || rec.phone || 'Not provided', email: a.email || '',
        address: a.address?.line ? [a.address.line, a.address.city, a.address.state, a.address.pin].filter(Boolean).join(', ') : 'Not provided',
        allergies, conditions: String(diagnosis || ''), notes: String(notes || '')
      },
      doctor: { name: doctor.name, credentials: doctor.credentials, regNo: doctor.regNo },
      items, deliveryNotes: notes || undefined
    });
    await tx.carePatient.update({ where: { id: rec.id }, data: { orderId: order.id, orderStatus: 'awaiting_payment', deliveredDate: '' } });
    await addTimeline(tx, rec.id, 'prescription_issued', `Doctor issued prescription for order ${order.id}.`, 'Doctor');
    return { ok: true, orderId: order.id, patientAccountId: rec.consultation?.patientId || null };
  });
}

// Doctor's Prescriptions page and dashboard step dots (Sent, Reviewed, Paid, Dispatched).
export async function sentPrescriptions() {
  const rows = await db.prescription.findMany({ where: { status: 'sent' }, include: { order: true }, orderBy: { sentAt: 'desc' } });
  return rows.map((rx) => {
    const st = rx.order ? rx.order.status : 'cancelled';
    const dispatched = DISPATCHED.includes(st);
    const reviewed = REVIEWED.includes(st);
    const flags = [true, reviewed, rx.requiresPayment ? rx.paid : dispatched, dispatched];
    return {
      id: rx.id, ...rx.patient, dx: rx.diagnosis || '—', notes: rx.notes, meds: rx.meds, orderId: rx.order?.id || '', status: st, flags,
      requiresPayment: rx.requiresPayment, paid: rx.paid,
      st: st === 'delivered' ? 5 : flags[3] ? 4 : flags[2] ? 3 : flags[1] ? 2 : 1,
      tab: st === 'delivered' || st === 'cancelled' ? 'done' : 'sent',
      date: dateGB(rx.sentAt, { day: 'numeric', month: 'short', year: 'numeric' }), sentAt: rx.sentAt.getTime(), carePatientId: rx.carePatientId
    };
  });
}

// ---------------------------------------------------------------- Doctor: escalations and the bell
const ago = (ts) => {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return m + ' min ago';
  if (m < 1440) return Math.round(m / 60) + ' h ago';
  return dateGB(ts, { day: 'numeric', month: 'short' });
};
export async function openEscalations() {
  const rows = await db.escalation.findMany({ where: { status: 'open' }, include: { carePatient: true }, orderBy: { createdAt: 'desc' } });
  return rows.map((e) => ({ id: e.id, patientId: e.carePatientId, patientName: e.carePatient.name, urgency: e.urgency, reason: e.reason,
    createdAt: e.createdAt.getTime(), when: ago(e.createdAt.getTime()) }));
}
export async function bellItems() {
  const [escalations, ready, convos] = await Promise.all([openEscalations(), readyPatients(), doctorConversations()]);
  const rank = { urgent: 0, high: 1, normal: 2 };
  const items = escalations.sort((a, b) => rank[a.urgency] - rank[b.urgency] || b.createdAt - a.createdAt).map((e) => {
    const pt = ready.find((p) => p.coordId === e.patientId);
    return { kind: 'escalation', id: e.id, key: pt ? pt.id : '', tag: e.urgency[0].toUpperCase() + e.urgency.slice(1),
      k: e.urgency === 'normal' ? 'ch-new' : 'ch-alert', title: e.patientName || 'Patient', text: e.reason, when: e.when };
  });
  for (const p of ready) if (!p.sent) items.push({ kind: 'request', key: p.id, tag: 'New', k: 'ch-new', title: p.name, text: 'Ready for your review · ' + p.concern, when: p.time });
  for (const c of convos) {
    if (!c.unread) continue;
    const last = c.thread[c.thread.length - 1];
    items.push({ kind: 'message', key: c.n, owner: c.owner, tag: 'Message', k: 'ch-consult', title: c.n, text: last ? last.text : '', when: last?.time || 'Today' });
  }
  return items;
}

export { last10 };
