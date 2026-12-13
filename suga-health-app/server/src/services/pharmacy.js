// Pharmacy portal: prescription queue, stock check, shipping, inventory and the activity log.
// Ported from pharmacy/js/data.js. Every order status change also updates the coordinator's roster
// in the same transaction (this replaces the old browser-side sync()).
import { db, nextNumber } from '../db.js';
import { stamp, todayIST, ORDER_STATUS, initials as initialsOf } from '../lib/rules.js';
import { addTimeline, ensureDeliveryReminders } from './coordinator.js';
import catalog from '../data/pharmacy-catalog.json' with { type: 'json' };

export const PHARMACIST = 'Licensed Pharmacist on Duty (Lic. TN-PH-82914)';
export const DEFAULT_INVENTORY = catalog.DEFAULT_INVENTORY;
export const SAMPLE_ORDERS = catalog.SAMPLE_ORDERS;
export const REAL_DOCTORS = catalog.REAL_DOCTORS;

const productOut = ({ sort, listed, ...p }) => p;
// The order exactly as the pharmacy screens expect it, plus whether the patient still has to pay.
export function orderOut(o) {
  const rx = o.prescription;
  return {
    id: o.id, rxId: o.rxId, consultationId: o.consultationRef, orderDate: o.orderDate, timeAgo: ago(o.createdAt),
    status: o.status, priority: o.priority, patient: o.patient, doctor: o.doctor, items: o.items,
    packagingNotes: o.packagingNotes, deliveryNotes: o.deliveryNotes, totalAmount: o.totalAmount,
    pharmacistReview: o.pharmacistReview, shipping: o.shipping,
    awaitingPayment: !!(rx && rx.requiresPayment && !rx.paid && !['delivered', 'cancelled'].includes(o.status))
  };
}
function ago(d) {
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return m + ' min ago';
  if (m < 1440) return Math.round(m / 60) + ' h ago';
  return Math.round(m / 1440) + ' d ago';
}
const withRx = { include: { prescription: true } };

export async function listOrders() {
  return (await db.order.findMany({ where: { status: { not: 'cancelled' }, clearedAt: null }, orderBy: { createdAt: 'desc' }, ...withRx })).map(orderOut);
}
export async function listInventory() {
  return (await db.product.findMany({ where: { listed: true }, orderBy: { sort: 'asc' } })).map(productOut);
}
export async function listActivity() {
  const rows = await db.activity.findMany({ orderBy: { createdAt: 'desc' }, take: 50 });
  return rows.map((a) => ({
    id: a.id, text: a.text, type: a.type,
    time: a.createdAt.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })
  }));
}
export const logActivity = (tx, text, type = 'info') => tx.activity.create({ data: { text, type } });

// Pharmacy status -> coordinator roster status, timeline entry and (on delivery) follow-up reminders.
export async function syncToRoster(tx, order, status) {
  const rx = order.prescriptionId ? await tx.prescription.findUnique({ where: { id: order.prescriptionId } }) : null;
  if (!rx || !rx.carePatientId) return;
  const p = await tx.carePatient.findUnique({ where: { id: rx.carePatientId } });
  const next = ORDER_STATUS[status];
  if (!p || !next || p.orderId !== order.id || p.orderStatus === next) return;
  const data = { orderStatus: next };
  if (next === 'delivered') data.deliveredDate = todayIST();
  const u = await tx.carePatient.update({ where: { id: p.id }, data });
  await addTimeline(tx, p.id, 'order_' + next, next === 'cancelled'
    ? `Order ${order.id} was removed from the pharmacy queue and is cancelled.`
    : `Order ${order.id} ${next}.`, 'Pharmacy');
  if (next === 'delivered') await ensureDeliveryReminders(tx, u, order.id, u.deliveredDate);
}

// The order record for one or more prescribed items (used by the doctor and by "New Rx Order").
export async function buildOrder(tx, { patient, doctor, items, rxId, prescriptionId = null, deliveryNotes, priority = 'normal' }) {
  const n = await nextNumber(tx, 'order', 1001);
  const now = stamp();
  const first = items[0] || {};
  const order = await tx.order.create({
    data: {
      id: `ORD-${n}`, rxId: rxId || `RX-${2050 + n - 1000}`, prescriptionId, consultationRef: `CON-${7000 + n - 1000}`,
      orderDate: now, status: 'new', priority,
      patient: {
        id: patient.id || `SG-${5000 + n - 1000}`, name: patient.name, initials: initialsOf(patient.name) || 'PT',
        age: patient.age || 30, gender: patient.gender || 'Female', city: patient.city || 'Mumbai',
        phone: patient.phone || 'Not provided', email: patient.email || '', address: patient.address || 'Not provided',
        allergies: patient.allergies || [], conditions: patient.conditions || 'Clinical consultation completed', notes: patient.notes || ''
      },
      doctor: { name: doctor.name, credentials: doctor.credentials || '', regNo: doctor.regNo || '', consultDate: now },
      items,
      packagingNotes: items.some((i) => i.requiresColdChain)
        ? 'COLD-CHAIN MANDATE: Insulated container with 2°C - 8°C gel pack.'
        : (first.category === 'Sexual health' ? 'DISCREET PACKAGING MANDATE: Opaque unbranded outer cardboard box.' : 'Standard tamper-evident Suga Health packaging.'),
      deliveryNotes: deliveryNotes || 'Deliver during business hours.',
      totalAmount: items.reduce((s, i) => s + (i.price || 0), 0),
      pharmacistReview: { pharmacistName: null, reviewTimestamp: null, stockVerified: false, batchVerified: false, coldChainPrepped: false, comments: '' },
      shipping: { carrier: 'Blue Dart Express Health', trackingId: null, courierContact: null, labelPrinted: false, dispatchedAt: null,
        estimatedDelivery: 'Within 24-48 hours', deliveredAt: null, transitEvents: [] }
    },
    ...withRx
  });
  await logActivity(tx, `New Rx order ${order.id} received for ${order.patient.name} (${first.name})`, 'order');
  return order;
}

// "New Rx Order" form on the pharmacy hub.
export async function createManualOrder(input) {
  const med = await db.product.findUnique({ where: { id: String(input.medId || '') } });
  if (!med || !med.listed) return { success: false, message: 'Select a medication.' };
  const qty = Math.max(1, parseInt(input.qty, 10) || 1);
  const doctor = REAL_DOCTORS.find((d) => d.name === input.doctorName) || REAL_DOCTORS[0];
  const order = await db.$transaction((tx) => buildOrder(tx, {
    patient: input.patient || {},
    doctor,
    items: [{
      medId: med.id, name: med.name, genericName: med.genericName, selectedBrand: input.selectedBrand || med.brandExamples[0],
      brandExamples: med.brandExamples, dosage: String(input.dosage || ''), qty, unit: med.unit, duration: '30 Days',
      batchAssigned: med.batchNumber, stockVerified: false, requiresColdChain: med.isColdChain, category: med.category, price: med.price * qty
    }]
  }));
  return { success: true, order: orderOut(order) };
}

// Core workflow: pharmacist verifies stock and moves the order to delivery.
export async function verifyStock(orderId, notes = '') {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, ...withRx });
    if (!order || order.status === 'cancelled') return { success: false, message: 'Order not found' };
    if (!['new', 'stock_checking'].includes(order.status)) return { success: false, message: `Order ${orderId} has already been verified.` };
    const rx = order.prescription;
    if (rx && rx.requiresPayment && !rx.paid) return { success: false, message: `Waiting for the patient to pay for order ${orderId}.` };

    const items = order.items.map((i) => ({ ...i }));
    for (const item of items) {
      const med = await tx.product.findUnique({ where: { id: item.medId } });
      if (!med || !med.listed) return { success: false, message: `Insufficient stock for ${item.name}! Available: 0, Needed: ${item.qty}` };
      // Atomic decrement that only succeeds when enough stock is left.
      const r = await tx.product.updateMany({ where: { id: med.id, currentStock: { gte: item.qty } }, data: { currentStock: { decrement: item.qty } } });
      if (!r.count) throw Object.assign(new Error('stock'), { userMessage: `Insufficient stock for ${med.name}! Available: ${med.currentStock}, Needed: ${item.qty}` });
      item.stockVerified = true;
      item.verifiedAt = new Date().toISOString();
    }
    const carrier = order.shipping.carrier || 'Blue Dart Express Health';
    const prefix = carrier.includes('Blue') ? 'BD' : carrier.includes('Delhivery') ? 'DL' : 'FX';
    const tracking = order.shipping.trackingId || `${prefix}-${Math.floor(100000000 + Math.random() * 900000000)}`;
    const now = stamp();
    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        status: 'ready_for_shipping', items,
        pharmacistReview: {
          pharmacistName: PHARMACIST, reviewTimestamp: now, stockVerified: true, batchVerified: true,
          coldChainPrepped: items.some((i) => i.requiresColdChain),
          comments: notes || 'All medications batch-verified from Suga Health inventory, checked against patient allergy record, and approved for dispatch.'
        },
        shipping: { ...order.shipping, trackingId: tracking, labelPrinted: true,
          transitEvents: [{ time: now, status: 'Stock Verified & Ready', note: `Approved by Licensed Pharmacist (Lic. TN-PH-82914). Transferred to Delivery Hub. Tracking #${tracking}` }] }
      },
      ...withRx
    });
    await logActivity(tx, `Order ${order.id} (${order.patient.name}) verified and moved to Delivery Section`, 'shipping');
    await syncToRoster(tx, updated, 'ready_for_shipping');
    return { success: true, order: orderOut(updated), trackingId: tracking,
      message: `Order ${order.id} for ${order.patient.name} has been verified and moved to Delivery & Shipping!` };
  }).catch((e) => { if (e.userMessage) return { success: false, message: e.userMessage }; throw e; });
}

// Shipping steps: dispatched -> out for delivery -> delivered.
const STEP = {
  dispatch: { from: ['ready_for_shipping'], to: 'in_transit', label: 'Dispatched' },
  out: { from: ['in_transit'], to: 'out_for_delivery', label: 'Out for Delivery' },
  deliver: { from: ['in_transit', 'out_for_delivery'], to: 'delivered', label: 'Delivered' }
};
export async function advanceShipment(orderId, step, opts = {}) {
  const s = STEP[step];
  if (!s) return { success: false, message: 'Unknown step' };
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) return { success: false, message: 'Order not found' };
    if (!s.from.includes(order.status)) return { success: false, message: `Order ${orderId} cannot be marked ${s.label.toLowerCase()} now.` };
    const now = stamp();
    const shipping = { ...order.shipping, transitEvents: [...(order.shipping.transitEvents || [])] };
    let text;
    if (step === 'dispatch') {
      if (opts.carrier) shipping.carrier = String(opts.carrier);
      shipping.dispatchedAt = now;
      shipping.transitEvents.push({ time: now, status: 'Dispatched', note: `Package handed over to ${shipping.carrier} courier pickup van` });
      text = [`Order ${order.id} dispatched via ${shipping.carrier}`, 'dispatch'];
    } else if (step === 'out') {
      shipping.transitEvents.push({ time: now, status: 'Out for Delivery', note: 'Shipment is out for delivery with local courier agent' });
      text = [`Order ${order.id} is Out for Delivery to ${order.patient.city}`, 'shipping'];
    } else {
      shipping.deliveredAt = now;
      shipping.transitEvents.push({ time: now, status: 'Delivered', note: `Successfully delivered and signed for by ${opts.recipient || order.patient.name}` });
      text = [`Order ${order.id} delivered to ${order.patient.name} (${order.patient.city})`, 'delivered'];
    }
    const updated = await tx.order.update({ where: { id: orderId }, data: { status: s.to, shipping }, ...withRx });
    await logActivity(tx, ...text);
    await syncToRoster(tx, updated, s.to);
    return { success: true, order: orderOut(updated) };
  });
}

// "Clear Queue": orders leave the pharmacy and are cancelled everywhere (patient, doctor, coordinator).
export async function clearQueue() {
  return db.$transaction(async (tx) => {
    // Orders still in progress are cancelled; delivered ones just leave the screen.
    const open = await tx.order.findMany({ where: { status: { notIn: ['cancelled', 'delivered'] }, clearedAt: null } });
    for (const o of open) {
      await tx.order.update({ where: { id: o.id }, data: { status: 'cancelled' } });
      await syncToRoster(tx, o, 'cancelled');
    }
    await tx.order.updateMany({ where: { clearedAt: null }, data: { clearedAt: new Date() } });
    await tx.activity.deleteMany({});
    return { success: true, cancelled: open.map((o) => o.id) };
  });
}
// "Load sample orders" for inspection. Sample orders have no patient behind them.
export async function loadSampleOrders() {
  return db.$transaction(async (tx) => {
    for (const s of SAMPLE_ORDERS) {
      const exists = await tx.order.findUnique({ where: { id: s.id } });
      const data = {
        rxId: s.rxId, consultationRef: s.consultationId, orderDate: s.orderDate, status: s.status, priority: s.priority || 'normal',
        patient: s.patient, doctor: s.doctor, items: s.items, packagingNotes: s.packagingNotes || '', deliveryNotes: s.deliveryNotes || '',
        totalAmount: s.totalAmount || 0, pharmacistReview: s.pharmacistReview, shipping: s.shipping
      };
      if (exists) await tx.order.update({ where: { id: s.id }, data: { ...data, clearedAt: null } });
      else await tx.order.create({ data: { id: s.id, ...data } });
    }
    return { success: true };
  });
}

// ---------------------------------------------------------------- Inventory
export async function updateStock(medId, delta) {
  const item = await db.product.findUnique({ where: { id: medId } });
  if (!item) return { success: false, message: 'Medication not found' };
  const currentStock = Math.max(0, item.currentStock + (parseInt(delta, 10) || 0));
  const u = await db.$transaction(async (tx) => {
    const x = await tx.product.update({ where: { id: medId }, data: { currentStock } });
    await logActivity(tx, `Stock count for ${x.genericName} adjusted to ${x.currentStock} ${x.unit}`, 'stock');
    return x;
  });
  return { success: true, item: productOut(u) };
}
export async function restock(medId, qty, batch, expiry) {
  const item = await db.product.findUnique({ where: { id: medId } });
  if (!item) return { success: false, message: 'Medication not found' };
  const n = Number(qty);
  if (Number.isNaN(n) || n <= 0 || !Number.isInteger(n)) return { success: false, message: 'Invalid quantity' };
  const data = { currentStock: { increment: n } };
  if (batch && String(batch).trim()) data.batchNumber = String(batch).trim();
  if (expiry && String(expiry).trim()) data.expiryDate = String(expiry).trim();
  const u = await db.$transaction(async (tx) => {
    const x = await tx.product.update({ where: { id: medId }, data });
    await logActivity(tx, `Received batch restock of ${n} ${x.unit} for ${x.genericName}`, 'stock');
    return x;
  });
  return { success: true, item: productOut(u) };
}
// Reload the 8 formulary products at 0 stock (the Medication Stock page's reset).
export async function loadZeroStockTemplate() {
  await db.$transaction(async (tx) => {
    for (const [i, p] of DEFAULT_INVENTORY.entries()) {
      await tx.product.upsert({ where: { id: p.id }, create: { ...p, sort: i, listed: true }, update: { ...p, sort: i, listed: true } });
    }
    await logActivity(tx, 'Loaded 8 formulary formulations initialized with 0 units in vault.', 'stock');
  });
  return { success: true };
}
// Empties the vault list (products stay in the database so past orders still resolve).
export async function clearInventory() {
  await db.$transaction(async (tx) => {
    await tx.product.updateMany({ data: { currentStock: 0, listed: false } });
    await logActivity(tx, 'All inventory wiped. Central vault is empty.', 'stock');
  });
  return { success: true };
}
