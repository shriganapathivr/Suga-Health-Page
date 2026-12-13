// The doctor portal's data, from the API. Keeps the function names and shapes the page logic was written
// against (they used to read browser storage), so the approved pages' logic runs unchanged.
// Changes are applied locally at once (so the screen reacts immediately), sent to the server, then reloaded.
import { api } from '../lib/api.js';

const RX = {
  'MED-TRZ-01': { n: 'Tirzepatide pen', dose: '2.5 mg', freq: 'Once weekly', dur: '4 weeks', qty: '1 pen' },
  'MED-ORL-02': { n: 'Orlistat', dose: '120 mg', freq: 'Three times daily with meals', dur: '28 days', qty: '1 bottle' },
  'MED-MNX-03': { n: 'Minoxidil 5% solution', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' },
  'MED-MNF-04': { n: 'Minoxidil 5% + Finasteride 0.1%', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' },
  'MED-OMX-05': { n: 'Oral minoxidil', dose: '5 mg', freq: 'Once daily', dur: '30 days', qty: '1 box' },
  'MED-SLD-06': { n: 'Sildenafil', dose: '100 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' },
  'MED-TDL-07': { n: 'Tadalafil', dose: '20 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' },
  'MED-DPX-08': { n: 'Dapoxetine', dose: '30 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' }
};
const CATEGORY = { 'MED-TRZ-01': 'Weight loss', 'MED-ORL-02': 'Weight loss', 'MED-MNX-03': 'Hair growth', 'MED-MNF-04': 'Hair growth', 'MED-OMX-05': 'Hair growth', 'MED-SLD-06': 'Sexual health', 'MED-TDL-07': 'Sexual health', 'MED-DPX-08': 'Sexual health' };
const CONCERN_DEFAULT = { 'Weight loss': 'MED-TRZ-01', 'Hair growth': 'MED-MNX-03', 'Sexual health': 'MED-TDL-07' };
const REVIEWED = ['stock_checking', 'ready_for_shipping', 'in_transit', 'out_for_delivery', 'delivered'];
const DISPATCHED = ['in_transit', 'out_for_delivery', 'delivered'];
const MAX_FILE = 1.5 * 1024 * 1024;

// Sample people built into the approved doctor screens.
const SAMPLE_DASHBOARD = ['Priya Raman', 'Arjun Mehta', 'Rahul Verma', 'Meera Iyer', 'Karan Shah', 'Vikram Nair', 'Sneha Kapoor'];
const SAMPLE_REQUESTS = [
  { name: 'Ananya Desai', age: 31, sex: 'Female', concern: 'Hair growth', time: '7:40 AM' },
  { name: 'Rohit Kulkarni', age: 38, sex: 'Male', concern: 'Weight loss', time: '7:22 AM' },
  { name: 'Farah Siddiqui', age: 42, sex: 'Female', concern: 'Weight loss', time: '7:05 AM' },
  { name: 'Nikhil Joshi', age: 26, sex: 'Male', concern: 'Hair growth', time: '6:48 AM' },
  { name: 'Deepak Rao', age: 47, sex: 'Male', concern: 'Sexual health', time: '6:30 AM' }
];

const plainName = (n) => String(n || '').replace(/\s*\(Sample\)\s*$/i, '').trim().toLowerCase();
const initials = (n) => plainName(n).split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();

// ---------------------------------------------------------------- Loaded data
let O = { doctor: null, patients: [], prescriptions: [], conversations: [], bell: [], escalations: [], products: [] };
const drafts = {}; // rxId -> editor state the doctor saved this session
const localLinks = {}; // rxId -> link created a moment ago, until the server confirms it
const notify = () => window.dispatchEvent(new Event('suga_link_updated'));
let loading = null;

export async function loadDoctorData() {
  loading = loading || api.get('/doctor/overview').finally(() => { loading = null; });
  O = await loading;
  for (const rx of O.prescriptions) delete localLinks[rx.id];
  notify();
  return O;
}
export const doctorData = () => O;
// Something failed on the server: show why and put the screen back to the server's state.
function failed(err) {
  const msg = (err && (err.error || err.message)) || 'Something went wrong. Please try again.';
  window.alert(msg);
  loadDoctorData().catch(() => {});
}
const run = (p) => p.then((r) => { if (r && r.ok === false) failed(r); else loadDoctorData(); }).catch(failed);

// ---------------------------------------------------------------- Medicines
function rxLine(medId) {
  if (!RX[medId]) throw new Error('Not a pharmacy product: ' + medId);
  return { med: medId, ...RX[medId] };
}
function products() {
  if (O.products.length) return O.products;
  return Object.keys(RX).map((id) => ({ id, n: RX[id].n + ' (out of stock)', category: CATEGORY[id], stock: 0 }));
}
const loadDraft = (rxId) => drafts[rxId] || null;
function saveDraft(rxId, draft) {
  drafts[rxId] = JSON.parse(JSON.stringify(draft));
  const pt = O.patients.find((p) => p.rxId === rxId);
  if (pt && pt.coordId) run(api.put('/doctor/drafts/' + encodeURIComponent(pt.coordId), draft));
}

// ---------------------------------------------------------------- Patients
function sampleRequestPatients() {
  return SAMPLE_REQUESTS.map((r, i) => ({
    id: 's_' + (i + 1), name: r.name, initials: initials(r.name), age: r.age, sex: r.sex, city: '—',
    pid: 'SG-1050' + (i + 1), concern: r.concern, time: r.time, status: 'new', rxId: 'RX-30' + (i + 1),
    height: '—', weight: '—', bmi: '—',
    answers: [{ q: 'Questionnaire', a: 'Sample request: no answers on file' }],
    allergies: ['Not recorded'], meds: [{ n: 'Not recorded', d: 'Sample request' }],
    photos: [], photoNote: 'No files uploaded', diagnosis: '—', rx: [rxLine(CONCERN_DEFAULT[r.concern])], notes: ''
  }));
}
function mergeDoctorPatients(list) {
  for (const p of sampleRequestPatients().concat(O.patients)) {
    if (!list.some((x) => x.id === p.id)) list.push(JSON.parse(JSON.stringify(p)));
  }
}
function applyToRequests(list) {
  for (const rp of O.patients) {
    const st = linkFor(rp.rxId) ? 'done' : 'new';
    const row = list.find((r) => r.key === rp.id);
    if (row) { row.st = st; continue; }
    list.unshift({ key: rp.id, n: rp.name, i: rp.initials, age: rp.age, sex: rp.sex, c: rp.concern,
      sub: rp.slot ? rp.slot.date : rp.time, wait: rp.slot ? rp.slot.slotIST : '—', st });
  }
}
function applyToPatients(list) {
  for (const rp of O.patients) {
    const link = linkFor(rp.rxId);
    const st = link ? 'active' : 'new';
    const row = list.find((r) => r.key === rp.id);
    if (row) { row.st = st; continue; }
    list.unshift({
      key: rp.id, n: rp.name, i: rp.initials, pid: rp.pid, age: rp.age, c: rp.concern,
      last: link ? new Date(link.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : rp.time,
      next: 'Not set', st
    });
  }
}
function canOpen(key) {
  if (SAMPLE_DASHBOARD.includes(key)) return true;
  if (SAMPLE_REQUESTS.some((r) => r.name === key)) return true;
  return O.patients.some((p) => p.id === key || p.name === key);
}

// ---------------------------------------------------------------- Prescriptions
function linkFor(rxId) {
  if (localLinks[rxId]) return localLinks[rxId];
  const rx = O.prescriptions.find((p) => p.id === rxId);
  if (!rx) return null;
  return { orderId: rx.orderId, status: rx.status, sentAt: rx.sentAt, flags: rx.flags, requiresPayment: rx.requiresPayment, paid: rx.paid,
    rx: { id: rx.id, n: rx.n, i: rx.i, age: rx.age, sex: rx.sex, pid: rx.pid, dx: rx.dx, notes: rx.notes, meds: rx.meds } };
}
function stepFlags(link) {
  if (link.flags) return link.flags;
  const dispatched = DISPATCHED.includes(link.status);
  return [true, REVIEWED.includes(link.status), link.requiresPayment ? !!link.paid : dispatched, dispatched];
}
function applyToPrescriptions(list) {
  const ids = new Set(O.prescriptions.map((p) => p.id).concat(Object.keys(localLinks)));
  for (const rxId of ids) {
    const link = linkFor(rxId);
    let row = list.find((r) => r.id === rxId);
    if (!row) { row = { ...link.rx }; list.unshift(row); }
    row.meds = link.rx.meds;
    row.dx = link.rx.dx || '—';
    const f = stepFlags(link);
    row.st = link.status === 'delivered' ? 5 : f[3] ? 4 : f[2] ? 3 : f[1] ? 2 : 1;
    row.tab = row.st === 5 || link.status === 'cancelled' ? 'done' : 'sent';
    row.date = new Date(link.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
function sendPrescription(patient) {
  if (linkFor(patient.rxId)) return linkFor(patient.rxId);
  const body = { diagnosis: patient.diagnosis, notes: patient.notes, rx: patient.rx };
  if (patient.coordId) body.carePatientId = patient.coordId;
  else body.sample = { name: patient.name, age: patient.age, sex: patient.sex, concern: patient.concern, pid: patient.pid, rxId: patient.rxId, city: patient.city };
  localLinks[patient.rxId] = {
    orderId: '', status: 'new', sentAt: Date.now(), requiresPayment: !!patient.consultId, paid: false,
    rx: { id: patient.rxId, n: patient.name, i: patient.initials, age: patient.age, sex: patient.sex, pid: patient.pid, dx: patient.diagnosis, notes: patient.notes, meds: patient.rx }
  };
  delete drafts[patient.rxId];
  run(api.post('/doctor/prescriptions', body));
  return localLinks[patient.rxId];
}

// ---------------------------------------------------------------- Messages
function clock() {
  const d = new Date();
  let h = d.getHours();
  const m = d.getMinutes();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
}
function mergeConversation(list) {
  for (let i = list.length - 1; i >= 0; i--) if (list[i].live) list.splice(i, 1);
  for (const c of [...O.conversations].reverse()) list.unshift(c);
}
function sendDoctorMessage(owner, text, extra = {}) {
  if (!owner) return false;
  const c = O.conversations.find((x) => x.owner === owner);
  if (c) c.thread = c.thread.concat([{ d: true, text, time: clock(), file: extra.file || null, link: extra.link || '', who: 'You' }]);
  notify();
  run(api.post('/doctor/conversations/' + encodeURIComponent(owner) + '/messages', { text, ...extra }));
  return true;
}
function readAttachment(file, done) {
  if (!file) return;
  if (file.size > MAX_FILE) { done(null, 'Files up to 1.5 MB can be sent for now. This one is ' + (file.size / 1048576).toFixed(1) + ' MB.'); return; }
  const r = new FileReader();
  r.onload = () => done({ name: file.name, size: file.size, type: file.type, data: r.result });
  r.onerror = () => done(null, 'That file could not be read.');
  r.readAsDataURL(file);
}
const fileSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

// Video consult: the room link is made here (so the new tab opens straight from the click),
// and the server sends it to the patient's messages.
function startVideo(pt) {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  const buf = new Uint32Array(12);
  crypto.getRandomValues(buf);
  let id = '';
  for (const n of buf) id += chars[n % chars.length];
  const url = 'https://meet.jit.si/SugaHealth-' + id;
  if (pt.coordId) run(api.post('/doctor/video', { carePatientId: pt.coordId, url }));
  return url;
}

// ---------------------------------------------------------------- Escalations and the bell
function escalationsFor(pt) {
  return O.escalations.filter((e) => (pt.coordId ? e.patientId === pt.coordId : plainName(e.patientName) === plainName(pt.name)));
}
function ackEscalation(id) {
  const e = O.escalations.find((x) => x.id === id);
  if (!e) return false;
  O.escalations = O.escalations.filter((x) => x.id !== id);
  O.bell = O.bell.filter((x) => x.id !== id);
  notify();
  run(api.post('/doctor/escalations/' + encodeURIComponent(id) + '/ack'));
  return true;
}
function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return m + ' min ago';
  if (m < 1440) return Math.round(m / 60) + ' h ago';
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const bellItems = () => O.bell;

export const SugaLink = {
  DOCTOR: 'Dr. Ananya Rao', rxLine, products, loadDraft, saveDraft, sendPrescription, linkFor, stepFlags,
  applyToPrescriptions, applyToRequests, applyToPatients, mergeDoctorPatients, canOpen,
  mergeConversation, sendDoctorMessage, readAttachment, fileSize, startVideo,
  escalationsFor, ackEscalation, ago, bellItems
};
