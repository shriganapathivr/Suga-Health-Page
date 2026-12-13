// End-to-end API test of the whole care workflow, across all four portals.
// Runs against its own database (suga_test), which it recreates on every run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import pg from 'pg';

const BASE_URL = 'postgresql://suga:suga@localhost:54329/';
process.env.DATABASE_URL = BASE_URL + 'suga_test';
process.env.OTP_MODE = 'demo';
process.env.SESSION_SECRET = 'test-secret-test-secret-test-secret';

let server, url, db, resetLimits;

before(async () => {
  const admin = new pg.Client({ connectionString: BASE_URL + 'postgres' });
  await admin.connect();
  await admin.query('DROP DATABASE IF EXISTS suga_test WITH (FORCE)');
  await admin.query('CREATE DATABASE suga_test');
  await admin.end();
  const env = { ...process.env, DATABASE_URL: process.env.DATABASE_URL };
  execSync('npx prisma migrate deploy', { env, stdio: 'ignore' });
  execSync('node prisma/seed.js', { env, stdio: 'ignore' });
  ({ db } = await import('../src/db.js'));
  ({ resetLimits } = await import('../src/lib/limit.js'));
  const { createApp } = await import('../src/app.js');
  server = createApp().listen(0);
  url = `http://localhost:${server.address().port}`;
});
after(async () => { server.close(); await db.$disconnect(); });

// A browser: keeps its own cookies.
function browser() {
  const jar = new Map();
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(url + path, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const [k, v] = pair.split('=');
      if (v) jar.set(k, v); else jar.delete(k);
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body: json };
  };
  return { get: (p) => call('GET', p), post: (p, b = {}, h) => call('POST', p, b, h), put: (p, b) => call('PUT', p, b), patch: (p, b) => call('PATCH', p, b), del: (p) => call('DELETE', p, {}) };
}

const answers = (name, phone, extra = {}) => ({
  about: { name, age: '34', sex: 'Female' }, phone, email: name.split(' ')[0].toLowerCase() + '@example.com',
  body: { units: 'metric', height: '162', weight: '84', bmi: '32.0 (Obese)' }, conditions: ['None'], medications: ['None'],
  allergies: ['Penicillin'], surgical: '', family: [], notes: '', address: { line: '1 Road', city: 'Chennai', state: 'TN', pin: '600001' },
  responses: {}, ...extra
});

const asha = browser();
const ravi = browser();
const coordinator = browser();
const doctor = browser();
const pharmacy = browser();
let ashaConsult, ashaRoster, rxId, orderId;

test('staff sign-in: wrong password is refused, right one works, roles are separate', async () => {
  resetLimits();
  let r = await doctor.post('/api/auth/staff/login', { portal: 'doctor', email: 'doctor@suga.health', password: 'nope' });
  assert.equal(r.status, 401);
  assert.equal(r.body.error, 'That email and password do not match.');
  r = await doctor.post('/api/auth/staff/login', { portal: 'pharmacy', email: 'doctor@suga.health', password: 'Doctor@2026' });
  assert.equal(r.status, 401, 'a doctor cannot sign in to the pharmacy');
  r = await doctor.post('/api/auth/staff/login', { portal: 'doctor', email: 'doctor@suga.health', password: 'Doctor@2026' });
  assert.equal(r.status, 200);
  assert.equal(r.body.staff.name, 'Dr. Ananya Rao');
  assert.equal((await pharmacy.post('/api/auth/staff/login', { portal: 'pharmacy', email: 'pharmacy@suga.health', password: 'Pharmacy@2026' })).status, 200);
  assert.equal((await coordinator.post('/api/auth/staff/login', { portal: 'coordinator', email: 'test.coordinator@suga.health', password: 'demo-pass-0000' })).status, 200);
  assert.equal((await doctor.get('/api/pharmacy/snapshot')).status, 401, 'doctor cookie does not open the pharmacy API');
  assert.equal((await pharmacy.get('/api/doctor/overview')).status, 401);
  assert.equal((await asha.get('/api/coordinator/snapshot')).status, 401);
  assert.equal((await asha.get('/api/auth/staff/doctor/me')).body.staff, null, 'signed-out check is quiet');
  assert.equal((await doctor.get('/api/auth/staff/doctor/me')).body.staff.email, 'doctor@suga.health');
});

test('mutations must be JSON', async () => {
  const r = await doctor.post('/api/doctor/video', 'carePatientId=x', { 'Content-Type': 'application/x-www-form-urlencoded' });
  assert.equal(r.status, 415);
});

test('patient submits a consultation and lands in the coordinator roster', async () => {
  const r = await asha.post('/api/patient/consultations', { area: 'Weight Loss', medicine: 'Tirzepatide', answers: answers('Asha Menon', '9876543210') });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.user, 'a new number is signed in straight away');
  ashaConsult = r.body.consultation.id;
  const snap = (await coordinator.get('/api/coordinator/snapshot')).body;
  ashaRoster = snap.patients.find((p) => p.consultationId === ashaConsult);
  assert.ok(ashaRoster, 'in roster');
  assert.equal(ashaRoster.orderStatus, 'awaiting_prescription');
  assert.equal(ashaRoster.orderId, '');
  assert.equal(ashaRoster.phone, '+91 98765 43210');
  assert.ok(snap.patients.some((p) => p.name === 'Aarav Mehta (Sample)'), 'sample roster seeded');
  const msgs = (await asha.get('/api/patient/messages')).body.messages;
  assert.equal(msgs[0].who, 'Care team');
});

test('someone else typing the same number is not signed in to that account', async () => {
  const stranger = browser();
  const r = await stranger.post('/api/patient/consultations', { area: 'Hair Growth', answers: answers('Asha Menon', '9876543210') });
  assert.equal(r.status, 200);
  assert.equal(r.body.needsSignIn, true);
  assert.equal(r.body.user, null);
  assert.equal((await stranger.get('/api/patient/dashboard')).status, 401);
  // With the one-time code they get in, and see both consultations.
  assert.equal((await stranger.post('/api/auth/patient/otp', { phone: '98765 43210' })).status, 200);
  assert.equal((await stranger.post('/api/auth/patient/verify', { phone: '9876543210', code: '12' })).status, 400);
  assert.equal((await stranger.post('/api/auth/patient/verify', { phone: '9876543210', code: '123456' })).status, 200);
  assert.equal((await stranger.get('/api/patient/dashboard')).body.consultations.length, 2);
});

test('coordinator asks for more info: the patient gets a message and sees "More info needed"', async () => {
  const r = await coordinator.post(`/api/coordinator/patients/${ashaRoster.id}/request-info`, { note: 'Please confirm your date of birth.' });
  assert.equal(r.status, 200);
  const dash = (await asha.get('/api/patient/dashboard')).body;
  assert.equal(dash.consultations.find((c) => c.id === ashaConsult).status.text, 'More info needed');
  const msgs = (await asha.get('/api/patient/messages')).body.messages;
  assert.match(msgs.at(-1).text, /Please confirm your date of birth\./);
  // Same note again: no duplicate message.
  await coordinator.post(`/api/coordinator/patients/${ashaRoster.id}/request-info`, { note: 'Please confirm your date of birth.' });
  assert.equal((await asha.get('/api/patient/messages')).body.messages.length, msgs.length);
});

test('ready for doctor needs the full checklist', async () => {
  let r = await coordinator.post(`/api/coordinator/patients/${ashaRoster.id}/ready`);
  assert.equal(r.status, 400);
  r = await coordinator.patch(`/api/coordinator/patients/${ashaRoster.id}/intake`, { identityVerified: true });
  assert.equal(r.body.complete, true);
  r = await coordinator.post(`/api/coordinator/patients/${ashaRoster.id}/ready`);
  assert.equal(r.status, 200);
});

test('doctor sees the patient, can only prescribe pharmacy products, and sends to the pharmacy', async () => {
  const ov = (await doctor.get('/api/doctor/overview')).body;
  const pt = ov.patients.find((p) => p.coordId === ashaRoster.id);
  assert.ok(pt, 'ready patient visible to doctor');
  assert.equal(pt.bmi, '32.0');
  assert.deepEqual(pt.allergies, ['Penicillin']);
  assert.equal(pt.rx[0].med, 'MED-TRZ-01', 'default medicine follows the patient answer');
  assert.ok(ov.products.every((p) => p.n.endsWith('(out of stock)')), 'all 8 start at 0 stock');
  assert.ok(ov.bell.some((b) => b.kind === 'request' && b.key === pt.id));
  rxId = pt.rxId;

  let r = await doctor.post('/api/doctor/prescriptions', { carePatientId: ashaRoster.id, diagnosis: 'Obesity', rx: [{ med: 'ASPIRIN', qty: '1' }] });
  assert.equal(r.status, 400, 'non-catalogue medicine refused');
  r = await doctor.put(`/api/doctor/drafts/${ashaRoster.id}`, { diagnosis: 'Obesity', notes: 'Start low', rx: [pt.rx[0]] });
  assert.equal(r.status, 200);
  r = await doctor.post('/api/doctor/prescriptions', { carePatientId: ashaRoster.id, diagnosis: 'Obesity', notes: 'Start low', rx: [pt.rx[0]] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  orderId = r.body.orderId;
  assert.match(orderId, /^ORD-\d{4}$/);
  r = await doctor.post('/api/doctor/prescriptions', { carePatientId: ashaRoster.id, diagnosis: 'Obesity', rx: [pt.rx[0]] });
  assert.equal(r.body.already, true, 'sending twice does not make a second order');

  const snap = (await coordinator.get('/api/coordinator/snapshot')).body;
  const rec = snap.patients.find((p) => p.id === ashaRoster.id);
  assert.equal(rec.orderId, orderId);
  assert.equal(rec.orderStatus, 'awaiting_payment');
  const ph = (await pharmacy.get('/api/pharmacy/snapshot')).body;
  const order = ph.orders.find((o) => o.id === orderId);
  assert.equal(order.awaitingPayment, true);
  assert.equal(order.items[0].medId, 'MED-TRZ-01');
  assert.equal(order.totalAmount, 6500);
  assert.deepEqual(order.patient.allergies, ['Penicillin']);
});

test('pharmacy cannot verify before payment or without stock; payment and restock unblock it', async () => {
  let r = await pharmacy.post(`/api/pharmacy/orders/${orderId}/verify`);
  assert.equal(r.status, 400);
  assert.match(r.body.message, /Waiting for the patient to pay/);

  assert.equal((await ravi.post('/api/patient/consultations', { area: 'Hair Growth', answers: answers('Ravi Kumar', '9123456780') })).status, 200);
  assert.equal((await ravi.post(`/api/patient/orders/${rxId}/pay`)).status, 400, "another patient cannot pay (or see) Asha's order");

  const dash = (await asha.get('/api/patient/dashboard')).body;
  assert.equal(dash.orders[0].status, 'Awaiting payment');
  assert.equal(dash.orders[0].canPay, true);
  assert.equal((await asha.post(`/api/patient/orders/${rxId}/pay`)).status, 200);
  assert.equal((await coordinator.get('/api/coordinator/snapshot')).body.patients.find((p) => p.id === ashaRoster.id).orderStatus, 'paid');

  r = await pharmacy.post(`/api/pharmacy/orders/${orderId}/verify`);
  assert.equal(r.status, 400);
  assert.match(r.body.message, /Insufficient stock/);
  assert.equal((await pharmacy.post('/api/pharmacy/inventory/MED-TRZ-01/restock', { qty: 5, batch: 'TRZ-NEW', expiry: '01/2029' })).status, 200);
  r = await pharmacy.post(`/api/pharmacy/orders/${orderId}/verify`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.trackingId, /^BD-\d{9}$/);
  const inv = (await pharmacy.get('/api/pharmacy/snapshot')).body.inventory.find((m) => m.id === 'MED-TRZ-01');
  assert.equal(inv.currentStock, 4);
  assert.equal((await pharmacy.post(`/api/pharmacy/orders/${orderId}/verify`)).status, 400, 'cannot verify twice');
});

test('shipping steps flow to the coordinator, the doctor and the patient; delivery creates reminders', async () => {
  assert.equal((await pharmacy.post(`/api/pharmacy/orders/${orderId}/deliver`)).status, 400, 'cannot deliver before dispatch');
  assert.equal((await pharmacy.post(`/api/pharmacy/orders/${orderId}/dispatch`, { carrier: 'Delhivery' })).status, 200);
  let rec = (await coordinator.get('/api/coordinator/snapshot')).body.patients.find((p) => p.id === ashaRoster.id);
  assert.equal(rec.orderStatus, 'shipped');
  assert.equal((await asha.get('/api/patient/dashboard')).body.orders[0].status, 'Shipped');
  assert.equal((await pharmacy.post(`/api/pharmacy/orders/${orderId}/out`)).status, 200);
  assert.equal((await pharmacy.post(`/api/pharmacy/orders/${orderId}/deliver`)).status, 200);
  const snap = (await coordinator.get('/api/coordinator/snapshot')).body;
  rec = snap.patients.find((p) => p.id === ashaRoster.id);
  assert.equal(rec.orderStatus, 'delivered');
  assert.equal(snap.reminders.filter((x) => x.patientId === ashaRoster.id).length, 3);
  assert.ok(snap.timeline.some((t) => t.patientId === ashaRoster.id && t.eventType === 'order_delivered'));
  const rx = (await doctor.get('/api/doctor/overview')).body.prescriptions.find((p) => p.id === rxId);
  assert.equal(rx.st, 5);
  assert.equal(rx.tab, 'done');
  const dash = (await asha.get('/api/patient/dashboard')).body;
  assert.equal(dash.orders[0].status, 'Delivered');
  assert.equal(dash.consultations.find((c) => c.id === ashaConsult).status.text, 'Approved');
});

test('Clear Queue cancels open orders everywhere', async () => {
  // Ravi: ready -> prescribed -> cleared from the pharmacy queue.
  const roster = (await coordinator.get('/api/coordinator/snapshot')).body.patients.find((p) => p.name === 'Ravi Kumar');
  await coordinator.patch(`/api/coordinator/patients/${roster.id}/intake`, { identityVerified: true });
  await coordinator.post(`/api/coordinator/patients/${roster.id}/ready`);
  const r = await doctor.post('/api/doctor/prescriptions', { carePatientId: roster.id, diagnosis: 'Hair loss', rx: [{ med: 'MED-MNX-03', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' }] });
  assert.equal(r.status, 200);
  assert.equal((await pharmacy.post('/api/pharmacy/queue/clear')).status, 200);
  assert.equal((await pharmacy.get('/api/pharmacy/snapshot')).body.orders.length, 0);
  const rec = (await coordinator.get('/api/coordinator/snapshot')).body.patients.find((p) => p.id === roster.id);
  assert.equal(rec.orderStatus, 'cancelled');
  const dash = (await ravi.get('/api/patient/dashboard')).body;
  assert.equal(dash.orders[0].status, 'Cancelled');
  assert.equal(dash.orders[0].canPay, false);
  // Asha's delivered order is history, not cancelled.
  assert.equal((await asha.get('/api/patient/dashboard')).body.orders[0].status, 'Delivered');
});

test('escalations reach the doctor and only the doctor acknowledges them', async () => {
  const r = await coordinator.post('/api/coordinator/checkins', { patientId: ashaRoster.id, severity: 'serious', note: 'Dizziness after first dose' });
  assert.equal(r.body.emergencyAlert, 'advise the patient to seek emergency care now');
  const ov = (await doctor.get('/api/doctor/overview')).body;
  const item = ov.bell.find((b) => b.kind === 'escalation' && /Dizziness/.test(b.text));
  assert.ok(item);
  assert.equal(item.tag, 'Urgent');
  assert.equal(ov.bell[0].tag, 'Urgent', 'urgent first');
  assert.equal((await coordinator.post(`/api/doctor/escalations/${item.id}/ack`)).status, 401, 'coordinator cannot acknowledge');
  assert.equal((await doctor.post(`/api/doctor/escalations/${item.id}/ack`)).status, 200);
  assert.ok(!(await doctor.get('/api/doctor/overview')).body.bell.some((b) => b.id === item.id));
});

test('messages: one thread per patient, both ways, files size-checked, video link sent', async () => {
  const me = (await asha.get('/api/auth/patient/me')).body.user;
  assert.equal((await asha.post('/api/patient/messages', { text: 'Is nausea normal?' })).status, 200);
  let conv = (await doctor.get('/api/doctor/overview')).body.conversations.find((c) => c.owner === me.id);
  assert.equal(conv.unread, 1);
  assert.equal(conv.thread.at(-1).who, 'Asha');
  assert.equal((await doctor.post(`/api/doctor/conversations/${me.id}/messages`, { text: 'Yes, mild nausea is common.' })).status, 200);
  const big = { name: 'scan.pdf', size: 2 * 1024 * 1024, type: 'application/pdf', data: 'data:application/pdf;base64,AAAA' };
  assert.equal((await doctor.post(`/api/doctor/conversations/${me.id}/messages`, { file: big })).status, 400);
  const small = { name: 'plan.pdf', size: 3, type: 'application/pdf', data: 'data:application/pdf;base64,AAAA' };
  assert.equal((await doctor.post(`/api/doctor/conversations/${me.id}/messages`, { text: 'Your plan', file: small })).status, 200);
  const v = await doctor.post('/api/doctor/video', { carePatientId: ashaRoster.id });
  assert.match(v.body.url, /^https:\/\/meet\.jit\.si\/SugaHealth-[a-z2-9]{12}$/);
  const thread = (await asha.get('/api/patient/messages')).body.messages;
  assert.equal(thread.at(-1).link, v.body.url);
  assert.equal(thread.at(-2).file.name, 'plan.pdf');
  assert.equal(thread.at(-3).who, 'Dr. Ananya Rao');
  conv = (await doctor.get('/api/doctor/overview')).body.conversations.find((c) => c.owner === me.id);
  assert.equal(conv.unread, 0);
  // Ravi only sees his own thread.
  assert.ok(!(await ravi.get('/api/patient/messages')).body.messages.some((m) => /nausea/.test(m.text)));
});

test('coordinator rules carried over: bookings, templates, tasks', async () => {
  const snap = (await coordinator.get('/api/coordinator/snapshot')).body;
  const date = snap.today.replace(/^(\d{4})/, (y) => String(Number(y) + 1));
  let r = await coordinator.post('/api/coordinator/bookings', { patientId: ashaRoster.id, doctorId: 'doc_1', date, slotIST: '10:30 AM IST' });
  assert.equal(r.status, 200);
  r = await coordinator.post('/api/coordinator/bookings', { patientId: 'pt_102', doctorId: 'doc_1', date, slotIST: '10:30 AM IST' });
  assert.match(r.body.error, /Doctor already has a booking/);
  r = await coordinator.post('/api/coordinator/bookings', { patientId: ashaRoster.id, doctorId: 'doc_2', date: '2020-01-01', slotIST: '10:30 AM IST' });
  assert.match(r.body.error, /Past dates/);
  r = await coordinator.post('/api/coordinator/templates', { title: 'Hello', body: 'Your tirzepatide is on the way' });
  assert.match(r.body.error, /tirzepatide/);
  r = await coordinator.post('/api/coordinator/tasks', { title: 'Call Asha', due: date, patientId: ashaRoster.id });
  assert.equal(r.status, 200);
  assert.equal((await coordinator.del(`/api/coordinator/tasks/${r.body.task.id}`)).status, 200);
  r = await coordinator.put('/api/coordinator/reminder-config', { days: '7, 3, 3, 60' });
  assert.deepEqual(r.body.reminderConfig.daysAfterDelivery, [3, 7, 60]);
});

test('sign-in limiter stops password guessing', async () => {
  resetLimits();
  const guesser = browser();
  let last;
  for (let i = 0; i < 11; i++) last = await guesser.post('/api/auth/staff/login', { portal: 'doctor', email: 'doctor@suga.health', password: 'x' + i });
  assert.equal(last.status, 429);
  resetLimits();
});

test('sign out clears the session', async () => {
  assert.equal((await doctor.post('/api/auth/staff/doctor/logout')).status, 200);
  assert.equal((await doctor.get('/api/doctor/overview')).status, 401);
  assert.equal((await doctor.get('/api/auth/staff/doctor/me')).body.staff, null);
});
