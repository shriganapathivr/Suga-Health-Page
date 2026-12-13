// Coordinator, doctor and pharmacy APIs. Each router only answers its own signed-in role.
import { Router } from 'express';
import { requireStaff } from '../auth.js';
import { publish } from '../events.js';
import * as coord from '../services/coordinator.js';
import * as pharmacy from '../services/pharmacy.js';
import * as clinic from '../services/clinic.js';

// Sends a service result and tells open portals which data changed.
const reply = (topics, statusKey = 'ok') => (res, result, patientId = null) => {
  const good = result[statusKey] !== false;
  if (good && topics) publish(topics, patientId);
  res.status(good ? 200 : 400).json(result);
};
const roster = reply(['patients']);
const ok = reply(null);

// ---------------------------------------------------------------- Care coordinator
export const coordinator = Router();
coordinator.use(requireStaff('COORDINATOR'));
coordinator.get('/snapshot', async (req, res) => res.json(await coord.snapshot(req.staff)));
coordinator.put('/profile', async (req, res) => ok(res, await coord.saveProfile(req.staff, req.body || {})));
coordinator.post('/patients', async (req, res) => roster(res, await coord.addPatient(req.body || {})));
coordinator.patch('/patients/:id', async (req, res) => roster(res, await coord.updatePatient(req.params.id, req.body || {})));
coordinator.post('/patients/:id/archive', async (req, res) => roster(res, await coord.archivePatient(req.params.id)));
coordinator.post('/patients/:id/restore', async (req, res) => roster(res, await coord.restorePatient(req.params.id)));
coordinator.patch('/patients/:id/intake', async (req, res) => roster(res, await coord.updateIntakeChecklist(req.params.id, req.body || {})));
coordinator.post('/patients/:id/request-info', async (req, res) => {
  const result = await coord.requestIntakeInfo(req.params.id, req.body.note);
  if (result.ok) publish(['patients', 'messages'], result.patientAccountId);
  res.status(result.ok ? 200 : 400).json(result);
});
coordinator.post('/patients/:id/ready', async (req, res) => roster(res, await coord.markReadyForDoctor(req.params.id)));
coordinator.post('/bookings', async (req, res) => roster(res, await coord.bookConsultation(req.body || {})));
coordinator.patch('/bookings/:id', async (req, res) => roster(res, await coord.rescheduleConsultation(req.params.id, req.body || {})));
coordinator.post('/bookings/:id/cancel', async (req, res) => roster(res, await coord.cancelConsultation(req.params.id, req.body.reason)));
coordinator.post('/escalations', async (req, res) => reply(['patients', 'escalations'])(res, await coord.createEscalation(req.body || {})));
coordinator.post('/escalations/:id/close', async (req, res) => reply(['patients', 'escalations'])(res, await coord.closeEscalation(req.params.id)));
coordinator.post('/checkins', async (req, res) => reply(['patients', 'escalations'])(res, await coord.logSideEffectCheckIn(req.body || {})));
coordinator.put('/reminder-config', async (req, res) => roster(res, await coord.setReminderSchedule(req.body.days)));
coordinator.patch('/reminders/:id', async (req, res) => roster(res, await coord.toggleReminder(req.params.id, !!req.body.done)));
coordinator.post('/tasks', async (req, res) => roster(res, await coord.addTask(req.body || {})));
coordinator.patch('/tasks/:id', async (req, res) => roster(res, await coord.updateTask(req.params.id, req.body || {})));
coordinator.delete('/tasks/:id', async (req, res) => roster(res, await coord.deleteTask(req.params.id)));
coordinator.post('/templates', async (req, res) => roster(res, await coord.addTemplate(req.body || {})));
coordinator.put('/templates/:id', async (req, res) => roster(res, await coord.updateTemplate(req.params.id, req.body || {})));
coordinator.delete('/templates/:id', async (req, res) => roster(res, await coord.deleteTemplate(req.params.id)));

// ---------------------------------------------------------------- Doctor
export const doctor = Router();
doctor.use(requireStaff('DOCTOR'));
doctor.get('/overview', async (req, res) => {
  const [patients, prescriptions, conversations, bell, escalations, products] = await Promise.all([
    clinic.readyPatients(), clinic.sentPrescriptions(), clinic.doctorConversations(), clinic.bellItems(), clinic.openEscalations(), clinic.prescribableProducts()
  ]);
  res.json({ doctor: { name: req.staff.name, email: req.staff.email, credentials: req.staff.credentials }, patients, prescriptions, conversations, bell, escalations, products });
});
doctor.put('/drafts/:carePatientId', async (req, res) => ok(res, await clinic.saveDraft(req.staff, req.params.carePatientId, req.body || {})));
doctor.post('/prescriptions', async (req, res) => {
  const result = await clinic.sendPrescription(req.staff, req.body || {});
  reply(['patients', 'orders', 'prescriptions'])(res, result, result.patientAccountId);
});
doctor.post('/conversations/:patientId/messages', async (req, res) =>
  reply(['messages'])(res, await clinic.sendDoctorMessage(req.staff, req.params.patientId, req.body || {}), req.params.patientId));
doctor.post('/conversations/:patientId/read', async (req, res) => reply(['messages'])(res, await clinic.markThreadRead(req.params.patientId)));
doctor.post('/video', async (req, res) => {
  const result = await clinic.startVideo(req.staff, req.body.carePatientId, req.body.url);
  reply(['messages'])(res, result, result.patientAccountId);
});
doctor.post('/escalations/:id/ack', async (req, res) => reply(['patients', 'escalations'])(res, await coord.acknowledgeEscalation(req.params.id, 'Doctor')));

// ---------------------------------------------------------------- Pharmacy
export const pharmacyApi = Router();
pharmacyApi.use(requireStaff('PHARMACIST'));
const orders = reply(['orders', 'patients', 'prescriptions'], 'success');
const stock = reply(['inventory'], 'success');
pharmacyApi.get('/snapshot', async (_req, res) => {
  const [orderList, inventory, activity] = await Promise.all([pharmacy.listOrders(), pharmacy.listInventory(), pharmacy.listActivity()]);
  res.json({ orders: orderList, inventory, activity, doctors: pharmacy.REAL_DOCTORS });
});
pharmacyApi.post('/orders', async (req, res) => orders(res, await pharmacy.createManualOrder(req.body || {})));
pharmacyApi.post('/orders/:id/verify', async (req, res) => orders(res, await pharmacy.verifyStock(req.params.id, req.body.notes)));
pharmacyApi.post('/orders/:id/:step', async (req, res) =>
  orders(res, await pharmacy.advanceShipment(req.params.id, req.params.step, req.body || {})));
pharmacyApi.post('/queue/clear', async (_req, res) => orders(res, await pharmacy.clearQueue()));
pharmacyApi.post('/queue/samples', async (_req, res) => orders(res, await pharmacy.loadSampleOrders()));
pharmacyApi.post('/inventory/:id/adjust', async (req, res) => stock(res, await pharmacy.updateStock(req.params.id, req.body.delta)));
pharmacyApi.post('/inventory/:id/restock', async (req, res) =>
  stock(res, await pharmacy.restock(req.params.id, req.body.qty, req.body.batch, req.body.expiry)));
pharmacyApi.post('/inventory/reset', async (_req, res) => stock(res, await pharmacy.loadZeroStockTemplate()));
pharmacyApi.post('/inventory/clear', async (_req, res) => stock(res, await pharmacy.clearInventory()));
