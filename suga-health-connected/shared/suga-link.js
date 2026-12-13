/* suga-link.js: connects the User, Coordinator, Doctor and Pharmacy portals.
   All four must be served from the same site, so they share browser storage.
   Uses SugaCoordinatorStore (coordinator-data.js) and PharmacyDB (pharmacy/js/data.js).
   Replace with a shared database and real login before real patients use it. */
(function (global) {
  'use strict';

  var LINK_KEY = 'suga_link_v1';            // prescriptions: rxId -> link
  var INTAKE_KEY = 'suga_link_intake_v1';   // user consultation id -> coordinator patient id
  var DRAFT_KEY = 'suga_rx_drafts_v1';      // rxId -> prescription the doctor is editing
  var NOTE_KEY = 'suga_link_notes_v1';      // consultation id -> last "more info" note sent to the patient
  var MSG_PREFIX = 'suga_msgs:';            // + patient key -> that patient's message thread
  var Store = global.SugaCoordinatorStore;
  var DOCTOR = 'Dr. Ananya Rao';

  var TRACK = { 'Weight Loss': 'Weight Loss', 'Hair Growth': 'Hair Health', 'Sexual Health': 'Sexual Health' };
  var CONCERN = { 'Weight Loss': 'Weight loss', 'Hair Growth': 'Hair growth', 'Sexual Health': 'Sexual health' };
  var CONCERN_OF_TRACK = { 'Weight Loss': 'Weight loss', 'Hair Health': 'Hair growth', 'Sexual Health': 'Sexual health' };
  var ORDER_STATUS = {
    stock_checking: 'verifying',
    ready_for_shipping: 'packed',
    in_transit: 'shipped',
    out_for_delivery: 'shipped',
    delivered: 'delivered',
    cancelled: 'cancelled'
  };
  var REVIEWED = ['stock_checking', 'ready_for_shipping', 'in_transit', 'out_for_delivery', 'delivered'];
  var DISPATCHED = ['in_transit', 'out_for_delivery', 'delivered'];
  var CLOSED = ['delivered', 'cancelled'];
  var SAMPLE_DASHBOARD = ['Priya Raman', 'Arjun Mehta', 'Rahul Verma', 'Meera Iyer', 'Karan Shah', 'Vikram Nair', 'Sneha Kapoor'];
  // Sample rows on the doctor's Requests page that had no patient record behind them.
  var SAMPLE_REQUESTS = [
    { name: 'Ananya Desai', age: 31, sex: 'Female', concern: 'Hair growth', time: '7:40 AM' },
    { name: 'Rohit Kulkarni', age: 38, sex: 'Male', concern: 'Weight loss', time: '7:22 AM' },
    { name: 'Farah Siddiqui', age: 42, sex: 'Female', concern: 'Weight loss', time: '7:05 AM' },
    { name: 'Nikhil Joshi', age: 26, sex: 'Male', concern: 'Hair growth', time: '6:48 AM' },
    { name: 'Deepak Rao', age: 47, sex: 'Male', concern: 'Sexual health', time: '6:30 AM' }
  ];

  // The only medicines a doctor can prescribe: the pharmacy's real products, shown by generic name.
  var RX = {
    'MED-TRZ-01': { n: 'Tirzepatide pen', dose: '2.5 mg', freq: 'Once weekly', dur: '4 weeks', qty: '1 pen' },
    'MED-ORL-02': { n: 'Orlistat', dose: '120 mg', freq: 'Three times daily with meals', dur: '28 days', qty: '1 bottle' },
    'MED-MNX-03': { n: 'Minoxidil 5% solution', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' },
    'MED-MNF-04': { n: 'Minoxidil 5% + Finasteride 0.1%', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' },
    'MED-OMX-05': { n: 'Oral minoxidil', dose: '5 mg', freq: 'Once daily', dur: '30 days', qty: '1 box' },
    'MED-SLD-06': { n: 'Sildenafil', dose: '100 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' },
    'MED-TDL-07': { n: 'Tadalafil', dose: '20 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' },
    'MED-DPX-08': { n: 'Dapoxetine', dose: '30 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '1 box' }
  };
  var AREA_DEFAULT = { 'Weight Loss': 'MED-TRZ-01', 'Hair Growth': 'MED-MNX-03', 'Sexual Health': 'MED-TDL-07' };
  var CONCERN_DEFAULT = { 'Weight loss': 'MED-TRZ-01', 'Hair growth': 'MED-MNX-03', 'Sexual health': 'MED-TDL-07' };
  var MEDICINE_ANSWER = [
    ['tirzepatide', 'MED-TRZ-01'], ['orlistat', 'MED-ORL-02'],
    ['minoxidil 5% + finasteride', 'MED-MNF-04'], ['minoxidil 5%', 'MED-MNX-03'], ['oral minoxidil', 'MED-OMX-05'],
    ['sildenafil', 'MED-SLD-06'], ['tadalafil', 'MED-TDL-07'], ['dapoxetine', 'MED-DPX-08']
  ];
  var WELCOME = 'Thanks for completing your intake. A clinician will review it within 24 hours and message you here.';
  var MAX_FILE = 1.5 * 1024 * 1024;

  function jsonGet(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function jsonSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  var readLinks = function () { return jsonGet(LINK_KEY, {}); };
  var writeLinks = function (links) { jsonSet(LINK_KEY, links); };
  var readIntake = function () { return jsonGet(INTAKE_KEY, {}); };
  var consults = function () { return jsonGet('suga_consults', []); };
  var last10 = function (s) { return String(s || '').replace(/\D/g, '').slice(-10); };
  var plainName = function (name) { return String(name || '').replace(/\s*\(Sample\)\s*$/i, '').trim().toLowerCase(); };
  var initials = function (name) { return plainName(name).split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); };
  var linkList = function () { var l = readLinks(); return Object.keys(l).map(function (k) { return l[k]; }); };

  function catalog() {
    if (global.PharmacyDB) { var inv = PharmacyDB.getInventory(); if (inv && inv.length) return inv; }
    return typeof DEFAULT_INVENTORY !== 'undefined' ? DEFAULT_INVENTORY : [];
  }
  function product(id) { return catalog().filter(function (m) { return m.id === id; })[0] || null; }

  // A prescription line for one real pharmacy product.
  function rxLine(medId) {
    var med = (typeof DEFAULT_INVENTORY !== 'undefined' ? DEFAULT_INVENTORY : []).filter(function (m) { return m.id === medId; })[0];
    if (!med || !RX[medId]) throw new Error('Not a pharmacy product: ' + medId);
    return Object.assign({ med: medId }, RX[medId]);
  }

  // The prescription editor's medicine list, in pharmacy order, with the pharmacy's live stock.
  function products() {
    var inv = typeof DEFAULT_INVENTORY !== 'undefined' ? DEFAULT_INVENTORY : [];
    return inv.filter(function (m) { return RX[m.id]; }).map(function (m) {
      var live = product(m.id);
      var stock = live ? Number(live.currentStock) || 0 : 0;
      return { id: m.id, n: RX[m.id].n + (stock > 0 ? '' : ' (out of stock)'), category: m.category, stock: stock };
    });
  }
  var loadDraft = function (rxId) { return jsonGet(DRAFT_KEY, {})[rxId] || null; };
  function saveDraft(rxId, draft) { var all = jsonGet(DRAFT_KEY, {}); all[rxId] = draft; jsonSet(DRAFT_KEY, all); }

  function addTimeline(db, patientId, eventType, summary, actor) {
    db.timeline.unshift({
      id: 'tl_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      patientId: patientId, eventType: eventType, summary: summary, actor: actor, ts: Date.now()
    });
  }

  function toItem(rx) {
    var med = rx.med ? product(rx.med) : null;
    var qty = parseInt(rx.qty, 10) || 1;
    var name = med ? med.genericName : rx.n;
    return {
      medId: med ? med.id : 'UNLISTED:' + rx.n,
      name: name,
      genericName: name,
      selectedBrand: med ? med.brandExamples[0] : rx.n,
      brandExamples: med ? med.brandExamples : [],
      dosage: [rx.dose, rx.freq, rx.dur, 'Prescribed: ' + rx.qty].join(' · '),
      qty: qty,
      unit: med ? med.unit : rx.qty.replace(/^\d+\s*/, ''),
      duration: rx.dur,
      batchAssigned: med ? med.batchNumber : 'Assigned on verification',
      stockVerified: false,
      requiresColdChain: med ? med.isColdChain : false,
      category: med ? med.category : '',
      price: med ? med.price * qty : 0
    };
  }

  // ---------------------------------------------------------------- Patients and their own data
  // A patient is identified by their phone number (the user page signs in by phone), else email, else name.
  function ownerOf(c) {
    var a = (c && c.answers) || {};
    return last10(a.phone) || String(a.email || '').trim().toLowerCase() || plainName(a.about && a.about.name);
  }
  function currentOwner() {
    var u = jsonGet('suga_user', null);
    if (!u) return '';
    return last10(u.phone) || String(u.email || '').trim().toLowerCase() || plainName(u.name);
  }
  function myConsults() {
    var me = currentOwner();
    return me ? consults().filter(function (c) { return c.answers && ownerOf(c) === me; }) : [];
  }
  function consultById(id) { return consults().filter(function (c) { return c.id === id; })[0] || null; }

  function msgKey(owner) { return MSG_PREFIX + owner; }
  function threadOf(owner) {
    var m = jsonGet(msgKey(owner), null);
    if (m) return m;
    // Messages saved before threads were per patient belong to whoever sent the latest consultation.
    var legacy = jsonGet('suga_msgs', null);
    var latest = consults().filter(function (c) { return c.answers; })[0];
    if (legacy && latest && ownerOf(latest) === owner) {
      jsonSet(msgKey(owner), legacy);
      try { localStorage.removeItem('suga_msgs'); } catch (e) { /* ignore */ }
      return legacy;
    }
    return [{ who: 'Care team', me: false, text: WELCOME }];
  }
  function saveThread(owner, msgs) { return jsonSet(msgKey(owner), msgs); }

  // ---------------------------------------------------------------- User -> Coordinator
  // Every consultation a patient submits becomes a patient in the coordinator's roster.
  function syncIntake() {
    if (!Store) return;
    var map = readIntake();
    var changed = false;
    consults().forEach(function (c) {
      if (!c.answers || map[c.id]) return;
      var a = c.answers;
      var phone = Store.normalizeIndiaPhone(a.phone).valid ? a.phone : '';
      var res = Store.addPatient({ name: a.about.name, phone: phone, cond: TRACK[c.area] || 'Weight Loss', note: '' });
      if (!res.ok) return;
      Store.updateIntakeChecklist(res.patient.id, {
        consentRecorded: true, questionnaireComplete: true, intakeNote: 'Submitted online by the patient.'
      });
      var db = Store.readDB();
      addTimeline(db, res.patient.id, 'new_intake', 'New intake submitted by ' + a.about.name + ' (' + (TRACK[c.area] || c.area) + ').', 'Patient');
      Store.writeDB(db);
      map[c.id] = res.patient.id;
      changed = true;
    });
    if (changed) jsonSet(INTAKE_KEY, map);
    clearPlaceholderOrders(map);
  }

  // Older saves gave every new intake an order number before any prescription existed.
  function clearPlaceholderOrders(map) {
    var ids = Object.keys(map).map(function (k) { return map[k]; });
    if (!ids.length) return;
    var prescribed = linkList().map(function (l) { return l.patientId; });
    var db = Store.readDB();
    var touched = false;
    db.patients.forEach(function (p) {
      if (ids.indexOf(p.id) < 0 || prescribed.indexOf(p.id) > -1) return;
      if (p.orderStatus === 'awaiting_payment' && /^ORD-9\d{3}$/.test(p.orderId || '')) {
        p.orderStatus = 'awaiting_prescription';
        p.orderId = '';
        touched = true;
      }
    });
    if (touched) Store.writeDB(db);
  }

  // When the coordinator asks for more information, the patient gets it as a message.
  function notifyInfoRequests() {
    if (!Store) return;
    var map = readIntake();
    var sent = jsonGet(NOTE_KEY, {});
    var changed = false;
    consults().forEach(function (c) {
      var rec = map[c.id] && coordPatient(map[c.id]);
      if (!rec || rec.intakeStatus !== 'info_requested' || !rec.intakeNote || sent[c.id] === rec.intakeNote) return;
      var owner = ownerOf(c);
      var msgs = threadOf(owner);
      msgs.push({ who: 'Care team', me: false, time: clock(),
        text: 'We need a little more information for your ' + (CONCERN[c.area] || c.area).toLowerCase() + ' consultation (' + c.id + '): ' + rec.intakeNote + ' Please reply here.' });
      saveThread(owner, msgs);
      sent[c.id] = rec.intakeNote;
      changed = true;
    });
    if (changed) jsonSet(NOTE_KEY, sent);
  }

  // ---------------------------------------------------------------- Coordinator -> Doctor
  function coordPatient(id) { return Store ? Store.getPatientById(id) : null; }
  function defaultMed(area, said) {
    var medId = AREA_DEFAULT[area] || CONCERN_DEFAULT[area] || 'MED-TRZ-01';
    said = String(said || '').toLowerCase();
    MEDICINE_ANSWER.some(function (pair) { if (said.indexOf(pair[0]) === 0) { medId = pair[1]; return true; } return false; });
    return medId;
  }

  // Patients the coordinator marked "Ready for doctor": from the User page (with their answers),
  // or added by the coordinator directly (only the details the coordinator holds).
  function realPatients() {
    if (!Store) return [];
    var map = readIntake();
    var byCoord = {};
    Object.keys(map).forEach(function (cid) { byCoord[map[cid]] = cid; });
    var all = consults();
    var out = [];
    Store.listPatients(false).forEach(function (rec) {
      if (rec.archived || rec.intakeStatus !== 'ready_for_doctor') return;
      var c = byCoord[rec.id] && all.filter(function (x) { return x.id === byCoord[rec.id]; })[0];
      if (c && c.answers) { out.push(fromConsult(c, rec)); return; }
      var concern = CONCERN_OF_TRACK[rec.cond] || rec.cond;
      out.push({
        id: 'c_' + rec.id, name: rec.name, initials: initials(rec.name), age: '—', sex: '—', city: '—',
        pid: rec.id, concern: concern, time: new Date(rec.createdAt || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        status: 'new', rxId: 'RX-C' + String(rec.id).replace(/\D/g, '').slice(-6),
        height: '—', weight: '—', bmi: '—',
        answers: [{ q: 'Intake', a: rec.intakeNote || 'Checked by the care coordinator' }, { q: 'Coordinator note', a: rec.note || 'None' }],
        allergies: ['Not recorded'], meds: [{ n: 'Not recorded', d: 'Ask the patient before prescribing' }],
        photos: [], photoNote: 'No files uploaded', diagnosis: '—', rx: [rxLine(CONCERN_DEFAULT[concern] || 'MED-TRZ-01')], notes: '',
        coordId: rec.id, consultId: '', phone: rec.phone || '', address: ''
      });
    });
    return out;
  }
  function fromConsult(c, rec) {
    var a = c.answers;
    var algs = (a.allergies || []).map(function (x) { return /^no known allergies$/i.test(x) ? 'None reported' : x; });
    var meds = (a.medications || []).filter(function (x) { return x !== 'None'; });
    var bmi = String(a.body && a.body.bmi || '').split(' ')[0];
    return {
      id: 'u_' + c.id, name: a.about.name, initials: initials(a.about.name), age: a.about.age, sex: a.about.sex,
      city: (a.address && a.address.city) || '—', pid: c.id, concern: CONCERN[c.area] || c.area, time: c.date, status: 'new',
      rxId: 'RX-1' + String(c.id).replace(/\D/g, ''),
      height: a.body && a.body.height ? (a.body.units === 'metric' ? a.body.height + ' cm' : a.body.height) : '—',
      weight: a.body && a.body.weight ? a.body.weight + (a.body.units === 'metric' ? ' kg' : ' lb') : '—',
      bmi: bmi || '—',
      answers: [
        { q: 'Medical conditions', a: (a.conditions || []).join(', ') || 'None' },
        { q: 'Surgical history', a: a.surgical || 'None' },
        { q: 'Family history', a: (a.family || []).join(', ') || 'None' },
        { q: 'Notes from the patient', a: a.notes || 'None' }
      ],
      allergies: algs.length ? algs : ['None reported'],
      meds: meds.length ? meds.map(function (m) { return { n: m, d: 'Reported by the patient' }; }) : [{ n: 'No current medicines', d: 'Patient confirmed' }],
      photos: [], photoNote: 'No files uploaded',
      diagnosis: '—', rx: [rxLine(defaultMed(c.area, c.medicine))], notes: '',
      coordId: rec.id, consultId: c.id, owner: ownerOf(c), phone: a.phone,
      address: a.address && a.address.line ? [a.address.line, a.address.city, a.address.state, a.address.pin].filter(Boolean).join(', ') : ''
    };
  }
  function sampleRequestPatients() {
    return SAMPLE_REQUESTS.map(function (r, i) {
      return {
        id: 's_' + (i + 1), name: r.name, initials: initials(r.name), age: r.age, sex: r.sex, city: '—',
        pid: 'SG-1050' + (i + 1), concern: r.concern, time: r.time, status: 'new', rxId: 'RX-30' + (i + 1),
        height: '—', weight: '—', bmi: '—',
        answers: [{ q: 'Questionnaire', a: 'Sample request: no answers on file' }],
        allergies: ['Not recorded'], meds: [{ n: 'Not recorded', d: 'Sample request' }],
        photos: [], photoNote: 'No files uploaded', diagnosis: '—', rx: [rxLine(CONCERN_DEFAULT[r.concern])], notes: ''
      };
    });
  }
  function mergeDoctorPatients(list) {
    sampleRequestPatients().concat(realPatients()).forEach(function (p) {
      var at = list.map(function (x) { return x.id; }).indexOf(p.id);
      if (at < 0) list.push(p);
    });
  }

  // Requests page: one row per ready patient (keyed by record, so two consultations stay two rows).
  function applyToRequests(list) {
    if (!Store) return;
    var booked = Store.listConsultations().filter(function (c) { return c.status !== 'cancelled'; });
    realPatients().forEach(function (rp) {
      var slot = booked.filter(function (c) { return c.patientId === rp.coordId; })[0];
      var st = readLinks()[rp.rxId] ? 'done' : 'new';
      var row = list.filter(function (r) { return r.key === rp.id; })[0];
      if (row) { row.st = st; return; }
      list.unshift({
        key: rp.id, n: rp.name, i: rp.initials, age: rp.age, sex: rp.sex,
        c: rp.concern, sub: slot ? slot.date : rp.time, wait: slot ? slot.slotIST : '—', st: st
      });
    });
  }
  // Patients page: real patients alongside the samples.
  function applyToPatients(list) {
    realPatients().forEach(function (rp) {
      var link = readLinks()[rp.rxId];
      var row = list.filter(function (r) { return r.key === rp.id; })[0];
      var st = link ? 'active' : 'new';
      if (row) { row.st = st; return; }
      list.unshift({
        key: rp.id, n: rp.name, i: rp.initials, pid: rp.pid, age: rp.age, c: rp.concern,
        last: link ? new Date(link.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : rp.time,
        next: 'Not set', st: st
      });
    });
  }
  function canOpen(key) {
    if (SAMPLE_DASHBOARD.indexOf(key) >= 0) return true;
    if (SAMPLE_REQUESTS.some(function (r) { return r.name === key; })) return true;
    return realPatients().some(function (p) { return p.id === key || p.name === key; });
  }

  // ---------------------------------------------------------------- Doctor -> Pharmacy and Coordinator
  function sendPrescription(patient, doctor) {
    var links = readLinks();
    if (links[patient.rxId]) return links[patient.rxId];

    var items = patient.rx.map(toItem);
    var db = Store.readDB();
    var rec = patient.coordId
      ? db.patients.filter(function (p) { return p.id === patient.coordId; })[0]
      : db.patients.filter(function (p) { return plainName(p.name) === plainName(patient.name); })[0];
    if (!rec) {
      rec = {
        id: 'pt_' + patient.pid, name: patient.name, phone: '', cond: TRACK[Object.keys(CONCERN).filter(function (k) { return CONCERN[k] === patient.concern; })[0]] || patient.concern,
        note: '', contacted: false, archived: false,
        intakeStatus: 'pending_review', intakeNote: '',
        intake: { identityVerified: false, consentRecorded: false, questionnaireComplete: false },
        createdAt: Date.now()
      };
      db.patients.unshift(rec);
    }

    var created = PharmacyDB.createOrder({
      name: patient.name, age: patient.age, gender: patient.sex, city: patient.city,
      phone: patient.phone || rec.phone || 'Not provided', address: patient.address || 'Not provided',
      allergies: patient.allergies.filter(function (a) { return a !== 'None reported' && a !== 'Not recorded'; }),
      conditions: patient.diagnosis, notes: patient.notes
    }, doctor, items[0]);

    var orders = PharmacyDB.getOrders();
    var order = orders.filter(function (o) { return o.id === created.id; })[0];
    order.rxId = patient.rxId;
    order.patient.id = patient.pid;
    order.items = items;
    order.totalAmount = items.reduce(function (sum, i) { return sum + i.price; }, 0);
    if (patient.notes) order.deliveryNotes = patient.notes;

    rec.orderId = order.id;
    rec.orderStatus = 'awaiting_payment';
    rec.deliveredDate = '';
    rec.updatedAt = Date.now();
    addTimeline(db, rec.id, 'prescription_issued', 'Doctor issued prescription for order ' + order.id + '.', 'Doctor');
    Store.writeDB(db);

    links[patient.rxId] = {
      orderId: order.id, patientId: rec.id, name: patient.name, status: 'new',
      sentAt: Date.now(), total: order.totalAmount,
      requiresPayment: !!patient.consultId, paid: false, userConsultId: patient.consultId || '',
      itemsText: patient.rx.map(function (m) { return m.n; }).join(', '),
      area: Object.keys(CONCERN).filter(function (k) { return CONCERN[k] === patient.concern; })[0] || '',
      rx: { id: patient.rxId, n: patient.name, i: patient.initials, age: patient.age, sex: patient.sex, pid: patient.pid, dx: patient.diagnosis, notes: patient.notes, meds: patient.rx }
    };
    writeLinks(links);
    var drafts = jsonGet(DRAFT_KEY, {}); delete drafts[patient.rxId]; jsonSet(DRAFT_KEY, drafts);
    PharmacyDB.saveOrders(orders);
    return links[patient.rxId];
  }

  // ---------------------------------------------------------------- Pharmacy -> Coordinator, Doctor, User
  function sync() {
    syncIntake();
    notifyInfoRequests();
    if (!global.PharmacyDB || !Store) return;
    var links = readLinks();
    var orders = PharmacyDB.getOrders();
    var db = null;
    var changed = false;
    Object.keys(links).forEach(function (rxId) {
      var link = links[rxId];
      if (CLOSED.indexOf(link.status) > -1) return;
      var order = orders.filter(function (o) { return o.id === link.orderId && o.rxId === rxId && o.patient.name === link.name; })[0];
      // An order the pharmacy removed (for example with Clear Queue) is cancelled everywhere.
      var status = order ? order.status : 'cancelled';
      if (status === link.status) return;
      link.status = status;
      changed = true;
      var next = ORDER_STATUS[status];
      db = db || Store.readDB();
      var rec = db.patients.filter(function (p) { return p.id === link.patientId; })[0];
      if (!rec || !next || rec.orderId !== link.orderId || rec.orderStatus === next) return;
      rec.orderStatus = next;
      if (next === 'delivered') rec.deliveredDate = Store.getTodayIST();
      rec.updatedAt = Date.now();
      addTimeline(db, rec.id, 'order_' + next, next === 'cancelled'
        ? 'Order ' + link.orderId + ' was removed from the pharmacy queue and is cancelled.'
        : 'Order ' + link.orderId + ' ' + next + '.', 'Pharmacy');
    });
    if (db) Store.writeDB(db);
    if (changed) {
      writeLinks(links);
      Store.readDB(); // lets the coordinator store create the post-delivery reminders
    }
  }

  var linkFor = function (rxId) { return readLinks()[rxId] || null; };

  // Doctor dashboard: Sent, Reviewed, Paid, Dispatched
  function stepFlags(link) {
    var dispatched = DISPATCHED.indexOf(link.status) > -1;
    var reviewed = REVIEWED.indexOf(link.status) > -1;
    return [true, reviewed, link.requiresPayment ? !!link.paid : dispatched, dispatched];
  }

  // Doctor prescriptions page: Draft, Sent, Reviewed, Paid, Dispatched, Delivered
  function applyToPrescriptions(list) {
    var links = readLinks();
    Object.keys(links).forEach(function (rxId) {
      var link = links[rxId];
      var row = list.filter(function (r) { return r.id === rxId; })[0];
      if (!row) { row = Object.assign({}, link.rx); list.unshift(row); }
      row.meds = link.rx.meds;
      row.dx = link.rx.dx || '—';
      var f = stepFlags(link);
      row.st = link.status === 'delivered' ? 5 : f[3] ? 4 : f[2] ? 3 : f[1] ? 2 : 1;
      row.tab = row.st === 5 || link.status === 'cancelled' ? 'done' : 'sent';
      row.date = new Date(link.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    });
  }

  // Pharmacy: an order from an online patient cannot be packed until they have paid.
  function awaitingPayment(orderId) {
    return linkList().some(function (l) { return l.orderId === orderId && l.requiresPayment && !l.paid && CLOSED.indexOf(l.status) < 0; });
  }

  // ---------------------------------------------------------------- User dashboard
  var ORDER_LABEL = {
    stock_checking: 'Being prepared', ready_for_shipping: 'Packed', in_transit: 'Shipped',
    out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled'
  };
  function myConsultIds() { return myConsults().map(function (c) { return c.id; }); }

  function userOrders() {
    var mine = myConsultIds();
    return linkList()
      .filter(function (l) { return l.userConsultId && mine.indexOf(l.userConsultId) > -1; })
      .sort(function (a, b) { return b.sentAt - a.sentAt; })
      .map(function (l) {
        var cancelled = l.status === 'cancelled';
        return {
          rxId: l.rx.id, id: l.orderId, area: l.area, itemsText: l.itemsText, total: l.total, delivered: l.status === 'delivered',
          date: new Date(l.sentAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          status: cancelled ? 'Cancelled' : (l.status === 'new' || REVIEWED.indexOf(l.status) < 0 ? (l.paid ? 'Paid' : 'Awaiting payment') : ORDER_LABEL[l.status]),
          canPay: !l.paid && !cancelled
        };
      });
  }
  function consultStatus(consultId) {
    var sent = linkList().some(function (l) { return l.userConsultId === consultId; });
    if (sent) return { text: 'Approved', cls: 'is-ok' };
    var rec = Store && readIntake()[consultId] && coordPatient(readIntake()[consultId]);
    if (rec && rec.intakeStatus === 'info_requested') return { text: 'More info needed', cls: 'is-review' };
    return { text: 'Under review', cls: 'is-review' };
  }
  function payOrder(rxId) {
    var links = readLinks();
    var link = links[rxId];
    if (!link || link.paid || link.status === 'cancelled') return false;
    link.paid = true;
    writeLinks(links);
    if (Store) {
      var db = Store.readDB();
      var rec = db.patients.filter(function (p) { return p.id === link.patientId; })[0];
      if (rec && rec.orderStatus === 'awaiting_payment') {
        rec.orderStatus = 'paid';
        rec.updatedAt = Date.now();
        addTimeline(db, rec.id, 'order_paid', 'Payment received for order ' + link.orderId + '.', 'Patient');
        Store.writeDB(db);
      }
    }
    return true;
  }

  // ---------------------------------------------------------------- User <-> Doctor messages
  function clock() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
  }
  var myMsgKey = function () { return msgKey(currentOwner()); };
  var myThread = function () { return threadOf(currentOwner()); };
  var saveMyThread = function (msgs) { return saveThread(currentOwner(), msgs); };

  // One live conversation per patient who has sent a consultation, newest first.
  function mergeConversation(list) {
    for (var i = list.length - 1; i >= 0; i--) if (list[i].live) list.splice(i, 1);
    var seen = {};
    var real = realPatients();
    var people = [];
    consults().forEach(function (c) {
      if (!c.answers) return;
      var owner = ownerOf(c);
      if (!owner || seen[owner]) return;
      seen[owner] = true;
      people.push({ owner: owner, c: c });
    });
    people.reverse().forEach(function (p) {
      var c = p.c;
      var name = c.answers.about.name;
      var msgs = threadOf(p.owner);
      var trailing = 0;
      for (var j = msgs.length - 1; j >= 0 && msgs[j].me; j--) trailing++;
      var rp = real.filter(function (x) { return x.owner === p.owner; })[0];
      list.unshift({
        id: 'cu_' + p.owner, live: true, owner: p.owner, key: rp ? rp.id : name,
        n: name, i: initials(name), pid: c.id,
        c: CONCERN[c.area] || c.area, time: 'Today', unread: trailing, seen: 'Active now',
        thread: msgs.map(function (m) {
          return { d: !m.me, text: m.text, time: m.time || '', file: m.file || null, link: m.link || '',
            who: m.me ? name.split(' ')[0] : (m.who === DOCTOR ? 'You' : (m.who || 'Care team')) };
        })
      });
    });
  }
  function sendDoctorMessage(owner, text, extra) {
    if (!owner) return false;
    var msgs = threadOf(owner);
    msgs.push(Object.assign({ who: DOCTOR, me: false, text: text, time: clock() }, extra || {}));
    return saveThread(owner, msgs);
  }
  // Reads a file chosen by the doctor so it can travel in the message thread.
  function readAttachment(file, done) {
    if (!file) return;
    if (file.size > MAX_FILE) { done(null, 'Files up to 1.5 MB can be sent for now. This one is ' + (file.size / 1048576).toFixed(1) + ' MB.'); return; }
    var r = new FileReader();
    r.onload = function () { done({ name: file.name, size: file.size, type: file.type, data: r.result }); };
    r.onerror = function () { done(null, 'That file could not be read.'); };
    r.readAsDataURL(file);
  }
  function fileSize(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  // Video consult: opens a private video room and sends the patient the link in their messages.
  function startVideo(pt) {
    var id = '';
    var chars = 'abcdefghijkmnpqrstuvwxyz23456789';
    for (var i = 0; i < 12; i++) id += chars[Math.floor(Math.random() * chars.length)];
    var url = 'https://meet.jit.si/SugaHealth-' + id;
    var c = pt.consultId ? consultById(pt.consultId) : null;
    if (c) sendDoctorMessage(ownerOf(c), 'Your doctor has started a video consultation. Join the call here:', { link: url });
    return url;
  }

  // ---------------------------------------------------------------- Escalations for the doctor
  function openEscalations() {
    if (!Store) return [];
    return Store.listEscalations().filter(function (e) { return e.status === 'open'; });
  }
  function escalationsFor(pt) {
    return openEscalations().filter(function (e) {
      return pt.coordId ? e.patientId === pt.coordId : plainName(e.patientName) === plainName(pt.name);
    });
  }
  function ackEscalation(id) {
    var db = Store.readDB();
    var e = db.escalations.filter(function (x) { return x.id === id; })[0];
    if (!e || e.status !== 'open') return false;
    e.status = 'acknowledged';
    e.acknowledgedAt = Date.now();
    addTimeline(db, e.patientId, 'escalation_acknowledged', 'Doctor acknowledged ' + e.urgency + ' escalation: ' + e.reason, 'Doctor');
    Store.writeDB(db);
    return true;
  }
  function ago(ts) {
    var m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return 'Just now';
    if (m < 60) return m + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago';
    return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  // What the doctor's notification bell lists: escalations, new patients, unanswered messages.
  function bellItems() {
    var items = [];
    var real = realPatients();
    var rank = { urgent: 0, high: 1, normal: 2 };
    openEscalations().sort(function (a, b) { return rank[a.urgency] - rank[b.urgency] || b.createdAt - a.createdAt; }).forEach(function (e) {
      var pt = real.filter(function (p) { return p.coordId === e.patientId; })[0];
      items.push({
        kind: 'escalation', id: e.id, key: pt ? pt.id : '', tag: e.urgency.charAt(0).toUpperCase() + e.urgency.slice(1),
        k: e.urgency === 'normal' ? 'ch-new' : 'ch-alert', title: plainName(e.patientName) ? e.patientName : 'Patient',
        text: e.reason, when: ago(e.createdAt)
      });
    });
    var links = readLinks();
    real.forEach(function (p) {
      if (links[p.rxId]) return;
      items.push({ kind: 'request', key: p.id, tag: 'New', k: 'ch-new', title: p.name, text: 'Ready for your review · ' + p.concern, when: p.time });
    });
    var convos = [];
    mergeConversation(convos);
    convos.forEach(function (c) {
      if (!c.unread) return;
      var lastMsg = c.thread[c.thread.length - 1];
      items.push({ kind: 'message', key: c.n, tag: 'Message', k: 'ch-consult', title: c.n, text: lastMsg ? lastMsg.text : '', when: lastMsg && lastMsg.time ? lastMsg.time : 'Today' });
    });
    return items;
  }

  // ---------------------------------------------------------------- Pharmacy rules
  if (global.PharmacyDB) {
    var verify = PharmacyDB.verifyStockAndMoveToDelivery;
    PharmacyDB.verifyStockAndMoveToDelivery = function (orderId, notes) {
      var order = this.getOrders().filter(function (o) { return o.id === orderId; })[0];
      if (order) {
        var link = linkList().filter(function (l) { return l.orderId === orderId && l.rx.id === order.rxId; })[0];
        if (link && link.requiresPayment && !link.paid) {
          return { success: false, message: 'Waiting for the patient to pay for order ' + orderId + '.' };
        }
        var inventory = this.getInventory();
        var missing = order.items.filter(function (i) { return !inventory.some(function (m) { return m.id === i.medId; }); })[0];
        if (missing) return { success: false, message: 'Insufficient stock for ' + missing.name + '! Available: 0, Needed: ' + missing.qty };
      }
      return verify.call(this, orderId, notes);
    };
    var save = PharmacyDB.saveOrders;
    PharmacyDB.saveOrders = function (orders) {
      localStorage.setItem('suga_pharmacy_orders_v6', JSON.stringify(orders));
      sync();
      return save.call(this, orders);
    };
    // Clear Queue and similar tools remove orders without going through saveOrders' callers.
    ['clearOrders', 'loadSampleOrders'].forEach(function (fn) {
      if (typeof PharmacyDB[fn] !== 'function') return;
      var orig = PharmacyDB[fn];
      PharmacyDB[fn] = function () { var r = orig.apply(this, arguments); sync(); return r; };
    });
  }

  sync();

  // Refresh a page when another portal changes the data.
  global.addEventListener('storage', function () {
    sync();
    global.dispatchEvent(new Event('suga_orders_updated'));
    global.dispatchEvent(new Event('suga_link_updated'));
  });

  global.SugaLink = {
    DOCTOR: DOCTOR,
    rxLine: rxLine,
    products: products,
    loadDraft: loadDraft,
    saveDraft: saveDraft,
    sendPrescription: sendPrescription,
    linkFor: linkFor,
    stepFlags: stepFlags,
    applyToPrescriptions: applyToPrescriptions,
    applyToRequests: applyToRequests,
    applyToPatients: applyToPatients,
    mergeDoctorPatients: mergeDoctorPatients,
    canOpen: canOpen,
    awaitingPayment: awaitingPayment,
    myConsults: myConsults,
    userOrders: userOrders,
    consultStatus: consultStatus,
    payOrder: payOrder,
    myMsgKey: myMsgKey,
    myThread: myThread,
    saveMyThread: saveMyThread,
    mergeConversation: mergeConversation,
    sendDoctorMessage: sendDoctorMessage,
    readAttachment: readAttachment,
    fileSize: fileSize,
    startVideo: startVideo,
    escalationsFor: escalationsFor,
    ackEscalation: ackEscalation,
    bellItems: bellItems,
    ago: ago,
    clock: clock
  };
})(window);
