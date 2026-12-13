// Fills an empty database with what the portals need on day one:
// staff sign-ins, the pharmacy's 8 products (0 stock), the coordinator's templates and approved sample records.
// Safe to run more than once: existing rows are left alone.
import 'dotenv/config';
import { db } from '../src/db.js';
import { hashPassword } from '../src/auth.js';
import { DEFAULT_INVENTORY } from '../src/services/pharmacy.js';
import { offsetDateIST, addDaysYMD } from '../src/lib/rules.js';

const STAFF = [
  { role: 'DOCTOR', email: 'doctor@suga.health', name: 'Dr. Ananya Rao', credentials: 'MBBS, MD', regNo: 'Not provided', pw: process.env.SEED_DOCTOR_PASSWORD || 'Doctor@2026' },
  { role: 'PHARMACIST', email: 'pharmacy@suga.health', name: 'Licensed Pharmacist on Duty', credentials: 'B.Pharm', regNo: 'TN-PH-82914', pw: process.env.SEED_PHARMACY_PASSWORD || 'Pharmacy@2026' },
  {
    role: 'COORDINATOR', email: 'test.coordinator@suga.health', name: 'Ananya Rao', pw: process.env.SEED_COORDINATOR_PASSWORD || 'demo-pass-0000',
    profile: {
      phone: '', staffId: 'COORD-IN-104', license: 'IST-DESK-04', shift: 'Mon - Sat • 09:30 AM - 06:30 PM IST', department: 'Patient Care Coordination (IST)',
      bio: 'Care coordinator handling check-ins, intake readiness, IST scheduling, and record-and-escalate workflows. Does not give medical advice, edit prescriptions, or view doctor-patient chat.',
      lastSaved: ''
    }
  }
];

const TEMPLATES = [
  { title: 'Routine Care Check-In', body: 'Hi {name}, this is {coordinator} from suga.health checking in on your care schedule. How has your week been going? Reply here if you would like us to arrange a doctor callback in IST.' },
  { title: 'Follow-Up Reminder (IST)', body: 'Hi {name}, {coordinator} from suga.health here. Just a gentle reminder about your scheduled check-in. Please share a convenient time between 9:30 AM and 6:30 PM IST.' },
  { title: 'Delivery & Support Check-In', body: 'Hi {name}, this is {coordinator} from suga.health following up to confirm your package arrived smoothly. Reply anytime if you need coordinator assistance.' }
];

const H = 3600000;
const now = Date.now();
// The coordinator portal's approved sample roster (all marked "(Sample)").
const SAMPLE_PATIENTS = [
  { id: 'pt_101', rxId: 'RX-C9101', name: 'Aarav Mehta (Sample)', cond: 'Weight Loss', note: 'Week 3 check-in due; prefers callback 4:00 PM - 6:00 PM IST. Record updates and escalate clinical queries.', contacted: true, intakeNote: 'Add +91 phone number before marking Ready for doctor.', checks: [true, true, true], orderId: 'ORD-9001', orderStatus: 'delivered', deliveredDate: offsetDateIST(-5), created: 12, updated: 2 },
  { id: 'pt_102', rxId: 'RX-C9102', name: 'Priya Nair (Sample)', cond: 'Hair Health', note: 'Onboarding check-in pending; confirm IST availability for coordinator call.', contacted: false, intakeNote: 'Awaiting onboarding questionnaire completion.', checks: [true, true, false], orderId: 'ORD-9002', orderStatus: 'verifying', created: 24, updated: 5 },
  { id: 'pt_103', rxId: 'RX-C9103', name: 'Rohan Kulkarni (Sample)', cond: 'Sexual Health', note: 'Confirmed evening IST callback slot. Package coordination complete.', contacted: true, intakeNote: 'Add +91 phone number before marking Ready for doctor.', checks: [true, true, true], orderId: 'ORD-9003', orderStatus: 'shipped', created: 48, updated: 8 },
  { id: 'pt_104', rxId: 'RX-C9104', name: 'Meera Iyer (Sample)', cond: 'Weight Loss', note: 'Awaiting basic onboarding contact confirmation before scheduling doctor slot.', contacted: false, intakeStatus: 'info_requested', intakeNote: 'Requested updated ID confirmation.', checks: [false, true, true], orderId: 'ORD-9004', orderStatus: 'awaiting_payment', created: 72, updated: 12 },
  { id: 'pt_105', rxId: 'RX-C9105', name: 'Kabir Verma (Sample)', cond: 'Hair Health', note: 'Completed initial 30-day cycle and moved to archive for future check-in.', contacted: true, archived: true, intakeNote: 'Completed initial cycle (archived).', checks: [true, true, true], orderId: 'ORD-9005', orderStatus: 'delivered', deliveredDate: offsetDateIST(-35), created: 96, updated: 24 }
];

async function main() {
  for (const s of STAFF) {
    if (await db.staff.findUnique({ where: { email: s.email } })) continue;
    await db.staff.create({ data: {
      email: s.email, role: s.role, name: s.name, credentials: s.credentials || '', regNo: s.regNo || '',
      profile: s.profile || {}, passwordHash: await hashPassword(s.pw)
    } });
    console.log(`staff ${s.role.toLowerCase()}: ${s.email}`);
  }

  for (const [i, p] of DEFAULT_INVENTORY.entries()) {
    await db.product.upsert({ where: { id: p.id }, create: { ...p, sort: i }, update: {} });
  }

  if (!(await db.template.count())) {
    for (const [i, t] of TEMPLATES.entries()) await db.template.create({ data: { ...t, createdAt: new Date(now - (10 - i) * 1000) } });
  }

  if (!(await db.setting.findUnique({ where: { key: 'reminderConfig' } }))) {
    await db.setting.create({ data: { key: 'reminderConfig', value: { daysAfterDelivery: [3, 14, 30] } } });
  }

  if (process.env.SEED_SAMPLES !== 'false' && !(await db.carePatient.findFirst({ where: { isSample: true } }))) {
    for (const p of SAMPLE_PATIENTS) {
      await db.carePatient.create({ data: {
        id: p.id, rxId: p.rxId, name: p.name, cond: p.cond, note: p.note, contacted: p.contacted, archived: !!p.archived, isSample: true,
        intakeStatus: p.intakeStatus || 'pending_review', intakeNote: p.intakeNote,
        identityVerified: p.checks[0], consentRecorded: p.checks[1], questionnaireComplete: p.checks[2],
        orderId: p.orderId, orderStatus: p.orderStatus, deliveredDate: p.deliveredDate || '',
        createdAt: new Date(now - p.created * H), updatedAt: new Date(now - p.updated * H)
      } });
    }
    const tasks = [
      ['Call Priya Nair (Sample) to confirm IST callback slot', -2, false, 'pt_102', 10],
      ['Follow up with Meera Iyer (Sample) on onboarding info', 0, false, 'pt_104', 8],
      ['Confirm delivery receipt with Rohan Kulkarni (Sample)', 2, false, 'pt_103', 6],
      ['Log week 3 check-in summary for Aarav Mehta (Sample)', -1, true, 'pt_101', 4]
    ];
    for (const [title, due, done, pid, h] of tasks) {
      await db.task.create({ data: { title, due: offsetDateIST(due), done, carePatientId: pid, createdAt: new Date(now - h * H) } });
    }
    await db.booking.create({ data: {
      carePatientId: 'pt_101', doctorId: 'doc_1', doctorName: 'Dr. Siddharth Verma (Sample)', date: offsetDateIST(1), slotIST: '10:30 AM IST',
      notes: 'Scheduled follow-up consultation', createdAt: new Date(now - 6 * H)
    } });
    await db.escalation.create({ data: {
      carePatientId: 'pt_103', urgency: 'normal', reason: 'Patient requested doctor callback regarding schedule timing.', createdAt: new Date(now - 3 * H)
    } });
    await db.timelineEntry.createMany({ data: [
      { carePatientId: 'pt_101', eventType: 'order_delivered', summary: 'Order ORD-9001 delivered; post-delivery reminders generated (3, 14, 30 days).', actor: 'Pharmacy (Sample)', ts: new Date(now - 5 * H) },
      { carePatientId: 'pt_101', eventType: 'consultation_booked', summary: `Booked consultation with Dr. Siddharth Verma (Sample) for ${offsetDateIST(1)} at 10:30 AM IST.`, actor: 'Coordinator', ts: new Date(now - 6 * H) },
      { carePatientId: 'pt_103', eventType: 'escalation_opened', summary: 'Escalated to doctor (normal): Patient requested doctor callback regarding schedule timing.', actor: 'Coordinator', ts: new Date(now - 3 * H) }
    ] });
    // Follow-up reminders for the active delivered sample (archived pt_105 gets none).
    const aarav = SAMPLE_PATIENTS[0];
    for (const d of [3, 14, 30]) {
      await db.reminder.create({ data: { carePatientId: 'pt_101', orderId: aarav.orderId, dayOffset: d, deliveredDate: aarav.deliveredDate, dueDate: addDaysYMD(aarav.deliveredDate, d) } });
    }
    console.log('coordinator sample records added');
  }
  console.log('seed done');
}

main().finally(() => db.$disconnect());
