// Business rules shared by every portal, carried over unchanged from the front-end stores.

// ---------------------------------------------------------------- IST dates
export function nowIST() {
  const now = new Date();
  return new Date(now.getTime() + now.getTimezoneOffset() * 60000 + 5.5 * 3600000);
}
export function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const todayIST = () => ymd(nowIST());
export function offsetDateIST(days) {
  const d = nowIST();
  d.setDate(d.getDate() + days);
  return ymd(d);
}
export function addDaysYMD(date, days) {
  const p = String(date || '').split('-').map(Number);
  if (p.length !== 3 || p.some(Number.isNaN)) return offsetDateIST(days);
  const d = new Date(p[0], p[1] - 1, p[2]);
  d.setDate(d.getDate() + Number(days || 0));
  return ymd(d);
}
export function parseSlotMinutes(slot) {
  const m = String(slot || '').match(/^(\d{1,2}):(\d{2})\s*(AM|PM)\s*IST$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const ap = m[3].toUpperCase();
  if (ap === 'PM' && h !== 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return h * 60 + parseInt(m[2], 10);
}
export function isValidCalendarYMD(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || '').trim());
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === mo && dt.getUTCDate() === d;
}
export function isPastISTDateTime(date, slot) {
  const today = todayIST();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { past: true, reason: 'Select a valid date (YYYY-MM-DD).' };
  if (date < today) return { past: true, reason: 'Past dates are not allowed. Choose today or a future date (IST).' };
  if (slot && date === today) {
    const mins = parseSlotMinutes(slot);
    if (mins === null) return { past: true, reason: 'Select a valid IST time slot.' };
    const n = nowIST();
    if (mins <= n.getHours() * 60 + n.getMinutes()) {
      return { past: true, reason: 'Selected IST slot has already passed today. Choose a later slot or future date.' };
    }
  }
  return { past: false };
}
export function formatTimeIST(d = new Date()) {
  return d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true }) + ' IST';
}
// "12 Dec 2026, 04:15 pm" in India time, as the pharmacy screens show it.
export function stamp(d = new Date()) {
  return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) +
    ', ' + d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
}
export function clockIST(d = new Date()) {
  return d.toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
}

// ---------------------------------------------------------------- People
export function normalizeIndiaPhone(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return { valid: false, error: 'Phone number is required.' };
  let digits = cleaned.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return { valid: false, error: 'Enter a valid 10-digit Indian mobile number (+91 XXXXX XXXXX).' };
  }
  return { valid: true, digits10: digits, formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` };
}
export const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
export const last10 = (s) => String(s || '').replace(/\D/g, '').slice(-10);
export const plainName = (n) => String(n || '').replace(/\s*\(Sample\)\s*$/i, '').trim();
export const initials = (n) => plainName(n).toLowerCase().split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();

// Coordinator rule: no medicine names or medical conditions in patient outreach messages.
const RESTRICTED = [
  'glp-1', 'glp1', 'semaglutide', 'tirzepatide', 'ozempic', 'wegovy', 'mounjaro', 'rybelsus', 'minoxidil', 'finasteride',
  'dutasteride', 'tadalafil', 'sildenafil', 'pde-5', 'pde5', 'viagra', 'cialis', 'alopecia', 'weight loss', 'hair loss',
  'hair health', 'sexual health', 'erectile', 'obesity', 'diabetes', 'nausea', 'dosage', 'dose', 'titration',
  'prescription', 'medication', 'medicine', 'mg', 'tablet', 'scalp'
];
export function findRestrictedMessageTerm(text) {
  const lower = String(text || '').toLowerCase();
  for (const term of RESTRICTED) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, 'i').test(lower)) return term;
  }
  return null;
}
export function isIntakeComplete(p) {
  if (!p) return false;
  return String(p.name || '').trim().length >= 2 && normalizeIndiaPhone(p.phone).valid && Boolean(String(p.cond || '').trim()) &&
    !!p.identityVerified && !!p.consentRecorded && !!p.questionnaireComplete;
}

// ---------------------------------------------------------------- Clinical areas and medicines
export const TRACK = { 'Weight Loss': 'Weight Loss', 'Hair Growth': 'Hair Health', 'Sexual Health': 'Sexual Health' };
export const CONCERN = { 'Weight Loss': 'Weight loss', 'Hair Growth': 'Hair growth', 'Sexual Health': 'Sexual health' };
export const CONCERN_OF_TRACK = { 'Weight Loss': 'Weight loss', 'Hair Health': 'Hair growth', 'Sexual Health': 'Sexual health' };
export const AREA_OF_CONCERN = { 'Weight loss': 'Weight Loss', 'Hair growth': 'Hair Growth', 'Sexual health': 'Sexual Health' };

// Pharmacy order status -> coordinator order status.
export const ORDER_STATUS = {
  stock_checking: 'verifying', ready_for_shipping: 'packed', in_transit: 'shipped',
  out_for_delivery: 'shipped', delivered: 'delivered', cancelled: 'cancelled'
};
export const REVIEWED = ['stock_checking', 'ready_for_shipping', 'in_transit', 'out_for_delivery', 'delivered'];
export const DISPATCHED = ['in_transit', 'out_for_delivery', 'delivered'];
export const CLOSED = ['delivered', 'cancelled'];

// The only medicines a doctor can prescribe: the pharmacy's real products, by generic name.
export const RX = {
  'MED-TRZ-01': { n: 'Tirzepatide pen', dose: '2.5 mg', freq: 'Once weekly', dur: '4 weeks', qty: '1 pen' },
  'MED-ORL-02': { n: 'Orlistat', dose: '120 mg', freq: 'Three times daily with meals', dur: '28 days', qty: '1 bottle' },
  'MED-MNX-03': { n: 'Minoxidil 5% solution', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' },
  'MED-MNF-04': { n: 'Minoxidil 5% + Finasteride 0.1%', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' },
  'MED-OMX-05': { n: 'Oral minoxidil', dose: '5 mg', freq: 'Once daily', dur: '30 days', qty: '1 box' },
  'MED-SLD-06': { n: 'Sildenafil', dose: '100 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' },
  'MED-TDL-07': { n: 'Tadalafil', dose: '20 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' },
  'MED-DPX-08': { n: 'Dapoxetine', dose: '30 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' }
};
export const AREA_DEFAULT = { 'Weight Loss': 'MED-TRZ-01', 'Hair Growth': 'MED-MNX-03', 'Sexual Health': 'MED-TDL-07' };
export const CONCERN_DEFAULT = { 'Weight loss': 'MED-TRZ-01', 'Hair growth': 'MED-MNX-03', 'Sexual health': 'MED-TDL-07' };
const MEDICINE_ANSWER = [
  ['tirzepatide', 'MED-TRZ-01'], ['orlistat', 'MED-ORL-02'],
  ['minoxidil 5% + finasteride', 'MED-MNF-04'], ['minoxidil 5%', 'MED-MNX-03'], ['oral minoxidil', 'MED-OMX-05'],
  ['sildenafil', 'MED-SLD-06'], ['tadalafil', 'MED-TDL-07'], ['dapoxetine', 'MED-DPX-08']
];
export function rxLine(medId) {
  if (!RX[medId]) throw new Error('Not a pharmacy product: ' + medId);
  return { med: medId, ...RX[medId] };
}
export function defaultMed(area, said) {
  let medId = AREA_DEFAULT[area] || CONCERN_DEFAULT[area] || 'MED-TRZ-01';
  const s = String(said || '').toLowerCase();
  const hit = MEDICINE_ANSWER.find(([word]) => s.startsWith(word));
  if (hit) medId = hit[1];
  return medId;
}

export const WELCOME = 'Thanks for completing your intake. A clinician will review it within 24 hours and message you here.';
export const MAX_FILE = 1.5 * 1024 * 1024;
