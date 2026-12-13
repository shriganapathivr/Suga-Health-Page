// Care coordinator portal: roster, intake check, bookings, escalations, reminders, tasks, templates.
// Ported function-for-function from coordinator-data.js; results keep the same { ok, error, ... } shape.
import { db, nextNumber } from '../db.js';
import {
  todayIST, addDaysYMD, isValidCalendarYMD, isPastISTDateTime, formatTimeIST,
  normalizeIndiaPhone, isValidEmail, isIntakeComplete, findRestrictedMessageTerm
} from '../lib/rules.js';

export const DOCTORS = [
  { id: 'doc_1', name: 'Dr. Siddharth Verma (Sample)', track: 'Weight Loss' },
  { id: 'doc_2', name: 'Dr. Kavita Menon (Sample)', track: 'Hair Health' },
  { id: 'doc_3', name: 'Dr. Vikramaditya Joshi (Sample)', track: 'Sexual Health' }
];
export const IST_SLOTS = ['09:30 AM IST', '10:00 AM IST', '10:30 AM IST', '11:00 AM IST', '11:30 AM IST', '12:00 PM IST',
  '02:00 PM IST', '02:30 PM IST', '03:00 PM IST', '03:30 PM IST', '04:00 PM IST', '04:30 PM IST', '05:00 PM IST',
  '05:30 PM IST', '06:00 PM IST'];
export const DEFAULT_REMINDER_DAYS = [3, 14, 30];
const SEVERITIES = ['none', 'mild', 'moderate', 'serious'];
const fail = (error) => ({ ok: false, error });
const ms = (d) => (d ? new Date(d).getTime() : null);

// ---------------------------------------------------------------- Shapes the screens use
export function patientOut(p) {
  return {
    id: p.id, name: p.name, phone: p.phone, cond: p.cond, note: p.note, contacted: p.contacted, archived: p.archived,
    intakeStatus: p.intakeStatus, intakeNote: p.intakeNote,
    intake: { identityVerified: p.identityVerified, consentRecorded: p.consentRecorded, questionnaireComplete: p.questionnaireComplete },
    orderId: p.orderId, orderStatus: p.orderStatus, deliveredDate: p.deliveredDate,
    consultationId: p.consultationId || '', createdAt: ms(p.createdAt), updatedAt: ms(p.updatedAt)
  };
}
const bookingOut = (c) => ({ ...c, patientId: c.carePatientId, createdAt: ms(c.createdAt), updatedAt: ms(c.updatedAt) });
const escalationOut = (e) => ({
  id: e.id, patientId: e.carePatientId, patientName: e.carePatient ? e.carePatient.name : '', urgency: e.urgency, reason: e.reason,
  status: e.status, source: e.source, createdAt: ms(e.createdAt), acknowledgedAt: ms(e.acknowledgedAt), closedAt: ms(e.closedAt)
});
const reminderOut = (r) => ({ ...r, patientId: r.carePatientId, patientName: r.carePatient ? r.carePatient.name : '', createdAt: ms(r.createdAt) });
const taskOut = (t) => ({ id: t.id, title: t.title, due: t.due, done: t.done, patientId: t.carePatientId || '', createdAt: ms(t.createdAt) });
const timelineOut = (t) => ({ id: t.id, patientId: t.carePatientId, eventType: t.eventType, summary: t.summary, actor: t.actor, ts: ms(t.ts) });

export const addTimeline = (tx, carePatientId, eventType, summary, actor = 'Coordinator') =>
  tx.timelineEntry.create({ data: { carePatientId, eventType, summary, actor } });

// ---------------------------------------------------------------- Reminder schedule
export async function getReminderConfig(tx = db) {
  const row = await tx.setting.findUnique({ where: { key: 'reminderConfig' } });
  return row ? row.value : { daysAfterDelivery: [...DEFAULT_REMINDER_DAYS] };
}
// Creates any missing follow-up reminders for a delivered order (never duplicates).
export async function ensureDeliveryReminders(tx, p, orderId, deliveredDate) {
  if (!p || p.archived || !orderId || !deliveredDate) return [];
  const { daysAfterDelivery } = await getReminderConfig(tx);
  const created = [];
  for (const dayOffset of daysAfterDelivery) {
    const exists = await tx.reminder.findUnique({ where: { carePatientId_orderId_dayOffset: { carePatientId: p.id, orderId, dayOffset } } });
    if (exists) continue;
    created.push(await tx.reminder.create({
      data: { carePatientId: p.id, orderId, dayOffset, deliveredDate, dueDate: addDaysYMD(deliveredDate, dayOffset) }
    }));
  }
  return created;
}

// ---------------------------------------------------------------- Profile (the signed-in coordinator)
export function profileOut(staff) {
  const p = staff.profile || {};
  return {
    email: staff.email, name: staff.name, phone: p.phone || '', role: 'Care Coordinator', id: p.staffId || '',
    license: p.license || 'IST-DESK-04', shift: p.shift || '', department: p.department || 'Patient Care Coordination (IST)',
    bio: p.bio || '', lastSaved: p.lastSaved || ''
  };
}
export async function saveProfile(staff, input) {
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const rawPhone = String(input.phone || '').trim();
  let phone = '';
  if (rawPhone) {
    const check = normalizeIndiaPhone(rawPhone);
    if (!check.valid) return fail(check.error);
    phone = check.formatted;
  }
  const staffId = String(input.id || '').trim();
  const shift = String(input.shift || '').trim();
  if (!name || name.length < 2) return fail('Full name is required.');
  if (!isValidEmail(email)) return fail('Enter a valid email address.');
  if (!staffId) return fail('Staff Coordinator ID is required.');
  if (!shift) return fail('Shift schedule (IST) is required.');
  if (email !== staff.email && await db.staff.findUnique({ where: { email } })) return fail('That email is used by another account.');
  const prev = staff.profile || {};
  const updated = await db.staff.update({
    where: { id: staff.id },
    data: {
      name, email,
      profile: { ...prev, phone, staffId, license: String(input.license || '').trim() || 'IST-DESK-04', shift,
        bio: String(input.bio || '').trim() || prev.bio || '', lastSaved: 'Saved today at ' + formatTimeIST(new Date()) }
    }
  });
  return { ok: true, profile: profileOut(updated) };
}

// ---------------------------------------------------------------- Roster
export async function listPatients(includeArchived) {
  const rows = await db.carePatient.findMany({ where: includeArchived ? {} : { archived: false }, orderBy: { createdAt: 'desc' } });
  return rows.map(patientOut);
}
export async function getPatient(id) {
  const p = await db.carePatient.findUnique({ where: { id } });
  return p ? patientOut(p) : null;
}
export async function addPatient(input) {
  const name = String(input.name || '').trim();
  const rawPhone = String(input.phone || '').trim();
  let phone = '';
  if (rawPhone) {
    const check = normalizeIndiaPhone(rawPhone);
    if (!check.valid) return fail(check.error);
    phone = check.formatted;
  }
  const cond = String(input.cond || 'Weight Loss').trim();
  if (!name || name.length < 2) return fail('Patient full name is required.');
  const p = await db.$transaction(async (tx) => {
    const rxId = 'RX-C' + (await nextNumber(tx, 'rosterRx', 100001));
    const created = await tx.carePatient.create({ data: { rxId, name, phone, cond, note: String(input.note || '').trim() } });
    await addTimeline(tx, created.id, 'patient_added', `Added ${name} (${cond}) to Care Roster.`);
    return created;
  });
  return { ok: true, patient: patientOut(p) };
}
export async function updatePatient(id, patch) {
  const cur = await db.carePatient.findUnique({ where: { id } });
  if (!cur) return fail('Patient not found.');
  const data = {};
  if (patch.name !== undefined) {
    const name = String(patch.name).trim();
    if (!name || name.length < 2) return fail('Patient full name is required.');
    data.name = name;
  }
  if (patch.phone !== undefined) {
    const raw = String(patch.phone || '').trim();
    if (!raw) {
      data.phone = '';
      if (cur.intakeStatus === 'ready_for_doctor') data.intakeStatus = 'pending_review';
    } else {
      const check = normalizeIndiaPhone(raw);
      if (!check.valid) return fail(check.error);
      data.phone = check.formatted;
    }
  }
  if (patch.cond !== undefined) data.cond = String(patch.cond).trim() || cur.cond;
  if (patch.note !== undefined) data.note = String(patch.note).trim();
  if (patch.contacted !== undefined) data.contacted = !!patch.contacted;
  if (patch.archived !== undefined) data.archived = !!patch.archived;
  const p = await db.carePatient.update({ where: { id }, data });
  return { ok: true, patient: patientOut(p) };
}
export async function archivePatient(id) {
  const cur = await db.carePatient.findUnique({ where: { id } });
  if (!cur) return fail('Patient not found.');
  const p = await db.$transaction(async (tx) => {
    const u = await tx.carePatient.update({ where: { id }, data: { archived: true } });
    await addTimeline(tx, id, 'patient_archived', `Patient ${u.name} archived.`);
    return u;
  });
  return { ok: true, patient: patientOut(p) };
}
export async function restorePatient(id) {
  const cur = await db.carePatient.findUnique({ where: { id } });
  if (!cur) return fail('Patient not found.');
  const p = await db.$transaction(async (tx) => {
    const u = await tx.carePatient.update({ where: { id }, data: { archived: false } });
    await addTimeline(tx, id, 'patient_restored', `Patient ${u.name} restored to Active roster.`);
    if (u.orderStatus === 'delivered' && u.deliveredDate) await ensureDeliveryReminders(tx, u, u.orderId, u.deliveredDate);
    return u;
  });
  return { ok: true, patient: patientOut(p) };
}

// ---------------------------------------------------------------- Intake check
export async function updateIntakeChecklist(id, patch) {
  const cur = await db.carePatient.findUnique({ where: { id } });
  if (!cur) return fail('Patient not found.');
  const next = { ...cur };
  for (const k of ['identityVerified', 'consentRecorded', 'questionnaireComplete']) if (patch[k] !== undefined) next[k] = !!patch[k];
  if (patch.intakeNote !== undefined) next.intakeNote = String(patch.intakeNote).trim();
  if (!isIntakeComplete(next) && next.intakeStatus === 'ready_for_doctor') next.intakeStatus = 'pending_review';
  const p = await db.carePatient.update({
    where: { id },
    data: { identityVerified: next.identityVerified, consentRecorded: next.consentRecorded, questionnaireComplete: next.questionnaireComplete,
      intakeNote: next.intakeNote, intakeStatus: next.intakeStatus }
  });
  return { ok: true, patient: patientOut(p), complete: isIntakeComplete(p) };
}
export async function requestIntakeInfo(id, infoNote) {
  const note = String(infoNote || '').trim();
  if (!note) return fail('Enter what information is needed from the patient.');
  const cur = await db.carePatient.findUnique({ where: { id }, include: { consultation: true } });
  if (!cur) return fail('Patient not found.');
  const p = await db.$transaction(async (tx) => {
    const u = await tx.carePatient.update({ where: { id }, data: { intakeStatus: 'info_requested', intakeNote: note } });
    await addTimeline(tx, id, 'intake_info_requested', `Intake info requested: ${note}`);
    // The patient sees the request in their messages (once per note).
    if (cur.consultation && cur.infoNoteSent !== note) {
      const area = { 'Weight Loss': 'weight loss', 'Hair Growth': 'hair growth', 'Sexual Health': 'sexual health' }[cur.consultation.area] || cur.consultation.area.toLowerCase();
      await tx.message.create({ data: {
        patientId: cur.consultation.patientId, sender: 'CARE_TEAM', senderName: 'Care team',
        text: `We need a little more information for your ${area} consultation (${cur.consultation.id}): ${note} Please reply here.`
      } });
      await tx.carePatient.update({ where: { id }, data: { infoNoteSent: note } });
    }
    return u;
  });
  return { ok: true, patient: patientOut(p), patientAccountId: cur.consultation ? cur.consultation.patientId : null };
}
export async function markReadyForDoctor(id) {
  const cur = await db.carePatient.findUnique({ where: { id } });
  if (!cur) return fail('Patient not found.');
  if (cur.archived) return fail('Restore archived patient before marking Ready for doctor.');
  if (!isIntakeComplete(cur)) return fail('Complete all required intake details (name, +91 phone, track, and all 3 intake checkboxes) first.');
  const p = await db.$transaction(async (tx) => {
    const u = await tx.carePatient.update({ where: { id }, data: { intakeStatus: 'ready_for_doctor' } });
    await addTimeline(tx, id, 'intake_ready', 'Intake verified and marked Ready for doctor.');
    return u;
  });
  return { ok: true, patient: patientOut(p) };
}

// ---------------------------------------------------------------- Bookings
export async function listBookings(patientId) {
  const rows = await db.booking.findMany({ where: patientId ? { carePatientId: patientId } : {} });
  return rows.map(bookingOut).sort((a, b) => (a.date + a.slotIST).localeCompare(b.date + b.slotIST));
}
async function conflict(tx, { patientId, doctorId, date, slotIST, excludeId }) {
  const active = await tx.booking.findMany({ where: { status: { not: 'cancelled' }, date, slotIST, ...(excludeId ? { id: { not: excludeId } } : {}) } });
  if (active.some((c) => c.doctorId === doctorId)) return `Double booking blocked: Doctor already has a booking on ${date} at ${slotIST}.`;
  if (active.some((c) => c.carePatientId === patientId)) return `Double booking blocked: Patient already has a consultation on ${date} at ${slotIST}.`;
  return null;
}
function validateSlot(date, slotIST) {
  if (!isValidCalendarYMD(date)) return 'Select a valid date (YYYY-MM-DD).';
  if (!slotIST || !IST_SLOTS.includes(slotIST)) return 'Select a valid IST time slot.';
  const past = isPastISTDateTime(date, slotIST);
  return past.past ? past.reason : null;
}
export async function bookConsultation(input = {}) {
  const patientId = String(input.patientId || '').trim();
  const doctorId = String(input.doctorId || '').trim();
  const date = String(input.date || '').trim();
  const slotIST = String(input.slotIST || '').trim();
  if (!patientId) return fail('Select a patient.');
  const p = await db.carePatient.findUnique({ where: { id: patientId } });
  if (!p) return fail('Patient not found.');
  if (p.archived) return fail('Archived patients cannot have new bookings. Restore the patient first.');
  const doctor = DOCTORS.find((d) => d.id === doctorId);
  if (!doctor) return fail('Select a doctor.');
  const bad = validateSlot(date, slotIST);
  if (bad) return fail(bad);
  return db.$transaction(async (tx) => {
    const clash = await conflict(tx, { patientId, doctorId, date, slotIST });
    if (clash) return fail(clash);
    const c = await tx.booking.create({ data: { carePatientId: patientId, doctorId, doctorName: doctor.name, date, slotIST, notes: String(input.notes || '').trim() } });
    await addTimeline(tx, patientId, 'consultation_booked', `Booked consultation with ${doctor.name} for ${date} at ${slotIST}.`);
    return { ok: true, consultation: bookingOut(c) };
  }, { isolationLevel: 'Serializable' });
}
export async function rescheduleConsultation(id, input = {}) {
  const c = await db.booking.findUnique({ where: { id }, include: { carePatient: true } });
  if (!c) return fail('Consultation not found.');
  if (c.status === 'cancelled') return fail('Cancelled consultations cannot be rescheduled.');
  if (c.carePatient.archived) return fail('Restore archived patient before rescheduling consultations.');
  const doctor = DOCTORS.find((d) => d.id === String(input.doctorId || c.doctorId).trim());
  if (!doctor) return fail('Select a valid doctor.');
  const date = String(input.date || '').trim();
  const slotIST = String(input.slotIST || '').trim();
  const bad = validateSlot(date, slotIST);
  if (bad) return fail(bad);
  return db.$transaction(async (tx) => {
    const clash = await conflict(tx, { patientId: c.carePatientId, doctorId: doctor.id, date, slotIST, excludeId: id });
    if (clash) return fail(clash);
    const u = await tx.booking.update({ where: { id }, data: {
      doctorId: doctor.id, doctorName: doctor.name, date, slotIST, status: 'rescheduled',
      ...(input.notes !== undefined ? { notes: String(input.notes).trim() } : {})
    } });
    await addTimeline(tx, c.carePatientId, 'consultation_rescheduled', `Rescheduled consultation with ${doctor.name} to ${date} at ${slotIST}.`);
    return { ok: true, consultation: bookingOut(u) };
  }, { isolationLevel: 'Serializable' });
}
export async function cancelConsultation(id, reason) {
  const c = await db.booking.findUnique({ where: { id } });
  if (!c) return fail('Consultation not found.');
  if (c.status === 'cancelled') return fail('Consultation is already cancelled.');
  const cancelReason = String(reason || 'Cancelled by coordinator').trim();
  const u = await db.$transaction(async (tx) => {
    const x = await tx.booking.update({ where: { id }, data: { status: 'cancelled', cancelReason } });
    await addTimeline(tx, c.carePatientId, 'consultation_cancelled', `Cancelled consultation (${c.date} ${c.slotIST}): ${cancelReason}`);
    return x;
  });
  return { ok: true, consultation: bookingOut(u) };
}

// ---------------------------------------------------------------- Escalations and side-effect check-ins
export async function listEscalations(patientId) {
  const rows = await db.escalation.findMany({
    where: patientId ? { carePatientId: patientId } : {}, include: { carePatient: true }, orderBy: { createdAt: 'desc' }
  });
  return rows.map(escalationOut);
}
export async function createEscalation(input = {}) {
  const patientId = String(input.patientId || '').trim();
  const urgency = ['normal', 'high', 'urgent'].includes(input.urgency) ? input.urgency : 'normal';
  const reason = String(input.reason || '').trim();
  const source = String(input.source || 'coordinator');
  if (!patientId) return fail('Select a patient.');
  if (!reason || reason.length < 3) return fail('Escalation reason is required.');
  const p = await db.carePatient.findUnique({ where: { id: patientId } });
  if (!p) return fail('Patient not found.');
  const e = await db.$transaction(async (tx) => {
    const x = await tx.escalation.create({ data: { carePatientId: patientId, urgency, reason, source }, include: { carePatient: true } });
    await addTimeline(tx, patientId, 'escalation_opened', `Escalated to doctor (${urgency}): ${reason}`, source === 'side_effect_checkin' ? 'Side-Effect Check-In' : 'Coordinator');
    return x;
  });
  return { ok: true, escalation: escalationOut(e) };
}
// Only the doctor acknowledges escalations.
export async function acknowledgeEscalation(id, actor = 'Doctor') {
  const e = await db.escalation.findUnique({ where: { id } });
  if (!e) return fail('Escalation not found.');
  if (e.status !== 'open') return fail(`Escalation is currently "${e.status}" and cannot be acknowledged.`);
  const u = await db.$transaction(async (tx) => {
    const x = await tx.escalation.update({ where: { id }, data: { status: 'acknowledged', acknowledgedAt: new Date() }, include: { carePatient: true } });
    await addTimeline(tx, e.carePatientId, 'escalation_acknowledged', `Doctor acknowledged ${e.urgency} escalation: ${e.reason}`, actor);
    return x;
  });
  return { ok: true, escalation: escalationOut(u) };
}
export async function closeEscalation(id) {
  const e = await db.escalation.findUnique({ where: { id } });
  if (!e) return fail('Escalation not found.');
  if (e.status === 'closed') return fail('Escalation is already closed.');
  const u = await db.$transaction(async (tx) => {
    const x = await tx.escalation.update({ where: { id }, data: { status: 'closed', closedAt: new Date() }, include: { carePatient: true } });
    await addTimeline(tx, e.carePatientId, 'escalation_closed', `Escalation closed by coordinator: ${e.reason}`);
    return x;
  });
  return { ok: true, escalation: escalationOut(u) };
}
export async function logSideEffectCheckIn(input = {}) {
  const patientId = String(input.patientId || '').trim();
  const severity = SEVERITIES.includes(input.severity) ? input.severity : '';
  const note = String(input.note || '').trim();
  if (!patientId) return fail('Select a patient.');
  if (!severity) return fail('Select side-effect severity.');
  if (!note || note.length < 3) return fail("Record the patient's reported check-in notes.");
  const p = await db.carePatient.findUnique({ where: { id: patientId } });
  if (!p) return fail('Patient not found.');
  return db.$transaction(async (tx) => {
    const tl = await addTimeline(tx, patientId, severity === 'serious' ? 'side_effect_serious' : 'side_effect_checkin',
      `Side-effect check-in recorded (${severity}): ${note}`, 'Coordinator (Record & Escalate)');
    let escalation = null;
    let emergencyAlert = '';
    if (severity === 'serious') {
      const x = await tx.escalation.create({
        data: { carePatientId: patientId, urgency: 'urgent', reason: `Serious side-effect reported: ${note}`, source: 'side_effect_checkin' },
        include: { carePatient: true }
      });
      escalation = escalationOut(x);
      await addTimeline(tx, patientId, 'escalation_opened',
        'Urgent escalation created automatically from serious side-effect check-in. Action: advise the patient to seek emergency care now.', 'System');
      emergencyAlert = 'advise the patient to seek emergency care now';
    }
    return { ok: true, timelineEntry: timelineOut(tl), escalation, emergencyAlert };
  });
}

// ---------------------------------------------------------------- Timeline and reminders
export async function listTimeline(patientId) {
  const rows = await db.timelineEntry.findMany({ where: patientId ? { carePatientId: patientId } : {}, orderBy: { ts: 'desc' } });
  return rows.map(timelineOut);
}
export async function setReminderSchedule(daysInput) {
  const raw = Array.isArray(daysInput) ? daysInput : String(daysInput || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!raw.length) return fail('Enter at least one follow-up day count (e.g. 3, 14, 30).');
  const days = [];
  for (const item of raw) {
    const n = Number(item);
    if (!Number.isInteger(n) || n < 1 || n > 365) return fail(`Invalid day value "${item}". Use whole numbers between 1 and 365.`);
    if (!days.includes(n)) days.push(n);
  }
  days.sort((a, b) => a - b);
  const reminderConfig = { daysAfterDelivery: days };
  await db.$transaction(async (tx) => {
    await tx.setting.upsert({ where: { key: 'reminderConfig' }, create: { key: 'reminderConfig', value: reminderConfig }, update: { value: reminderConfig } });
    const delivered = await tx.carePatient.findMany({ where: { archived: false, orderStatus: 'delivered', deliveredDate: { not: '' } } });
    for (const p of delivered) await ensureDeliveryReminders(tx, p, p.orderId, p.deliveredDate);
  });
  return { ok: true, reminderConfig };
}
export async function listReminders(patientId) {
  const rows = await db.reminder.findMany({ where: patientId ? { carePatientId: patientId } : {}, include: { carePatient: true }, orderBy: { dueDate: 'asc' } });
  return rows.map(reminderOut);
}
export async function toggleReminder(id, done) {
  const r = await db.reminder.findUnique({ where: { id } });
  if (!r) return fail('Reminder not found.');
  const u = await db.reminder.update({ where: { id }, data: { status: done ? 'done' : 'pending' }, include: { carePatient: true } });
  return { ok: true, reminder: reminderOut(u) };
}

// ---------------------------------------------------------------- Tasks
export async function listTasks() {
  return (await db.task.findMany({ orderBy: { createdAt: 'desc' } })).map(taskOut);
}
export async function addTask(input = {}) {
  const title = String(input.title || '').trim();
  const due = String(input.due || '').trim();
  if (!title || title.length < 2) return fail('Task description is required.');
  if (!due) return fail('Due date is required.');
  const carePatientId = input.patientId && (await db.carePatient.findUnique({ where: { id: input.patientId } })) ? input.patientId : null;
  return { ok: true, task: taskOut(await db.task.create({ data: { title, due, carePatientId } })) };
}
export async function updateTask(id, patch = {}) {
  if (!(await db.task.findUnique({ where: { id } }))) return fail('Task not found.');
  const data = {};
  if (patch.title !== undefined) {
    const title = String(patch.title).trim();
    if (!title || title.length < 2) return fail('Task description is required.');
    data.title = title;
  }
  if (patch.due !== undefined) {
    const due = String(patch.due).trim();
    if (!due) return fail('Due date is required.');
    data.due = due;
  }
  if (patch.done !== undefined) data.done = !!patch.done;
  return { ok: true, task: taskOut(await db.task.update({ where: { id }, data })) };
}
export async function deleteTask(id) {
  const r = await db.task.deleteMany({ where: { id } });
  return r.count ? { ok: true } : fail('Task not found.');
}

// ---------------------------------------------------------------- Outreach templates
export async function listTemplates() {
  return (await db.template.findMany({ orderBy: { createdAt: 'asc' } })).map(({ id, title, body }) => ({ id, title, body }));
}
function checkTemplate(input) {
  const title = String(input.title || '').trim();
  const body = String(input.body || '').trim();
  if (!title) return { error: 'Template title is required.' };
  if (!body) return { error: 'Template message text is required.' };
  const badTitle = findRestrictedMessageTerm(title);
  if (badTitle) return { error: `Rule check: remove medicine/condition term "${badTitle}" from template title.` };
  const badBody = findRestrictedMessageTerm(body);
  if (badBody) return { error: `Rule check: remove medicine/condition term "${badBody}" from patient message.` };
  return { title, body };
}
export async function addTemplate(input = {}) {
  const t = checkTemplate(input);
  if (t.error) return fail(t.error);
  const row = await db.template.create({ data: { title: t.title, body: t.body } });
  return { ok: true, template: { id: row.id, title: row.title, body: row.body } };
}
export async function updateTemplate(id, input = {}) {
  const t = checkTemplate(input);
  if (t.error) return fail(t.error);
  if (!(await db.template.findUnique({ where: { id } }))) return fail('Template not found.');
  const row = await db.template.update({ where: { id }, data: { title: t.title, body: t.body } });
  return { ok: true, template: { id: row.id, title: row.title, body: row.body } };
}
export async function deleteTemplate(id) {
  if ((await db.template.count()) <= 1) return fail('Keep at least one outreach template.');
  const r = await db.template.deleteMany({ where: { id } });
  return r.count ? { ok: true } : fail('Template not found.');
}

// Everything the coordinator screen draws, in one request.
export async function snapshot(staff) {
  const [patients, consultations, escalations, timeline, reminders, tasks, templates, reminderConfig] = await Promise.all([
    listPatients(true), listBookings(), listEscalations(), listTimeline(), listReminders(), listTasks(), listTemplates(), getReminderConfig()
  ]);
  return { profile: profileOut(staff), patients, consultations, escalations, timeline, reminders, tasks, templates, reminderConfig,
    doctors: DOCTORS, slots: IST_SLOTS, today: todayIST() };
}
