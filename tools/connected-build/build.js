// Copies the four portals into suga-health-connected and adds the behaviour hooks.
// Only data and logic change: no markup, styles or wording of the approved designs.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const src = path.join(root, 'separate pages');
const out = path.join(root, 'suga-health-connected');

const copy = (from, to) => fs.cpSync(path.join(src, from), path.join(out, to), { recursive: true });
['index.html', 'requests.html', 'patients.html', 'prescriptions.html', 'messages.html', 'assets'].forEach(f => copy('DoctorPage/' + f, 'doctor/' + f));
['index.html', 'pharmacy.html', 'shipping.html', 'inventory.html', 'terms.html', 'privacy.html', 'css', 'js', 'assets'].forEach(f => copy('pharmacy/' + f, 'pharmacy/' + f));
['index.html', 'coordinator.html', 'coordinator-data.js', 'logo.png'].forEach(f => copy('coordinator/' + f, 'coordinator/' + f));
fs.cpSync(path.join(src, 'user-page'), path.join(out, 'user'), { recursive: true, filter: s => !/[\\/](\.git|\.gitignore|\.vercelignore|README\.md)$/.test(s) });

function edit(file, pairs) {
  const full = path.join(out, file);
  let text = fs.readFileSync(full, 'utf8');
  const crlf = text.includes('\r\n');
  for (let [find, replace] of pairs) {
    // match the file's own line endings
    if (crlf) { find = find.replace(/\r?\n/g, '\r\n'); replace = replace.replace(/\r?\n/g, '\r\n'); }
    if (!text.includes(find)) throw new Error(file + ': not found: ' + find.slice(0, 80));
    text = text.split(find).join(replace);
  }
  fs.writeFileSync(full, text);
}
const rx = id => "[SugaLink.rxLine('" + id + "')]";

const SCRIPTS = '<script src="../coordinator/coordinator-data.js"></script>\n' +
  '<script src="../pharmacy/js/data.js"></script>\n<script src="../shared/suga-link.js"></script>\n';
const LIVE = "  componentDidMount() { var self = this; window.addEventListener('suga_link_updated', function () { self.forceUpdate(); }); }\n";
const openDash = name => "if (SugaLink.canOpen(" + name + ")) location.href = 'index.html?patient=' + encodeURIComponent(" + name + ");";

// ------------------------------------------------------------------ Doctor
['index', 'requests', 'patients', 'prescriptions', 'messages'].forEach(p =>
  edit('doctor/' + p + '.html', [['<script src="./assets/dc-lite.js"></script>', SCRIPTS + '<script src="./assets/dc-lite.js"></script>']]));

// Dashboard: real products only, coordinator-ready patients, Send to pharmacy, live order progress
edit('doctor/index.html', [
  ["rx: [{ n: 'Semaglutide pen', dose: '0.25 mg', freq: 'Once weekly', dur: '4 weeks', qty: '1 pen' }],", 'rx: ' + rx('MED-TRZ-01') + ','],
  ["rx: [\n      { n: 'Finasteride', dose: '1 mg', freq: 'Once daily', dur: '90 days', qty: '90 tablets' },\n      { n: 'Minoxidil 5% solution', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' }\n    ],", 'rx: ' + rx('MED-MNF-04') + ','],
  ["rx: [{ n: 'Tadalafil', dose: '5 mg', freq: 'Once daily', dur: '30 days', qty: '30 tablets' }],", 'rx: ' + rx('MED-TDL-07') + ','],
  ["rx: [{ n: 'Minoxidil 2% solution', dose: '1 ml', freq: 'Twice daily', dur: '120 days', qty: '2 bottles' }],", 'rx: ' + rx('MED-MNX-03') + ','],
  ["rx: [{ n: 'Tirzepatide pen', dose: '2.5 mg', freq: 'Once weekly', dur: '4 weeks', qty: '1 pen' }],", 'rx: ' + rx('MED-TRZ-01') + ','],
  ["rx: [{ n: 'Sildenafil', dose: '50 mg', freq: 'As needed, max once a day', dur: '30 days', qty: '8 tablets' }],", 'rx: ' + rx('MED-SLD-06') + ','],
  ["rx: [{ n: 'Orlistat', dose: '120 mg', freq: 'Three times daily with meals', dur: '30 days', qty: '90 capsules' }],", 'rx: ' + rx('MED-ORL-02') + ','],
  ["    this.scrollTo = null;\n    this.listY = 0;\n  }\n",
   "    this.scrollTo = null;\n    this.listY = 0;\n" +
   "    SugaLink.mergeDoctorPatients(PATIENTS);\n" +
   "    var wanted = new URLSearchParams(location.search).get('patient');\n" +
   "    var hit = PATIENTS.filter(function (x) { return x.name === wanted; })[0];\n" +
   "    if (hit) { this.state.sel = hit.id; this.state.detail = true; }\n" +
   "  }\n" + LIVE],
  ["    var self = this;\n    var s = this.state;\n    var counts", "    SugaLink.mergeDoctorPatients(PATIENTS);\n    var self = this;\n    var s = this.state;\n    var counts"],
  ["    var st = this.state.stages[pt.id] || 0;\n    return",
   "    var st = SugaLink.linkFor(pt.rxId) ? 1 : (this.state.stages[pt.id] || 0);\n    return"],
  ["    var stage = s.stages[pt.id] || 0;\n",
   "    var link = SugaLink.linkFor(pt.rxId);\n    var flags = link ? SugaLink.stepFlags(link) : null;\n    var stage = link ? 1 : (s.stages[pt.id] || 0);\n"],
  ["      var done = i < stage;", "      var done = flags ? flags[i] : i < stage;"],
  ["      sentAt: s.sentAt[pt.id] || '',",
   "      sentAt: s.sentAt[pt.id] || (link ? 'Sent ' + new Date(link.sentAt).toLocaleString('en-IN') : ''),"],
  ["        if (sent) return;\n",
   "        if (sent) return;\n        SugaLink.sendPrescription(pt, { name: 'Dr. Ananya Rao', credentials: 'MBBS, MD', regNo: 'Not provided' });\n"]
]);

// Requests: coordinator-ready patients, Review button
edit('doctor/requests.html', [
  ["    this.state = { tab: 'new', f: 'All', ms: false };\n  }\n",
   "    this.state = { tab: 'new', f: 'All', ms: false };\n  }\n" + LIVE],
  ["    var tabs = TABS.map(", "    SugaLink.applyToRequests(REQ);\n    var tabs = TABS.map("],
  ["return Object.assign({}, r, { t: ST[r.st].t,",
   "return Object.assign({}, r, { open: function () { " + openDash('r.n') + " }, t: ST[r.st].t,"],
  ['aria-label="Review {{r.n}}"', 'aria-label="Review {{r.n}}" onClick="{{r.open}}"']
]);

// Patients: View history button
edit('doctor/patients.html', [
  ["}).map(function (p) { return Object.assign({}, p, { t: ST[p.st].t,",
   "}).map(function (p) { return Object.assign({}, p, { history: function () { location.href = 'prescriptions.html?patient=' + encodeURIComponent(p.n); }, t: ST[p.st].t,"],
  ['aria-label="View history for {{r.n}}"', 'aria-label="View history for {{r.n}}" onClick="{{r.history}}"']
]);

// Prescriptions: real products only, live status, patient history, Print and Download PDF
edit('doctor/prescriptions.html', [
  ["meds: [{ n: 'Minoxidil 2% solution', dose: '1 ml', freq: 'Twice daily', dur: '120 days', qty: '2 bottles' }] },", 'meds: ' + rx('MED-MNX-03') + ' },'],
  ["meds: [{ n: 'Minoxidil 2% solution', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '2 bottles' }] },", 'meds: ' + rx('MED-MNX-03') + ' },'],
  ["meds: [{ n: 'Tirzepatide pen', dose: '2.5 mg', freq: 'Once weekly', dur: '4 weeks', qty: '1 pen' }] },", 'meds: ' + rx('MED-TRZ-01') + ' },'],
  ["meds: [{ n: 'Semaglutide pen', dose: '0.25 mg', freq: 'Once weekly', dur: '4 weeks', qty: '1 pen' }] },", 'meds: ' + rx('MED-TRZ-01') + ' },'],
  ["meds: [{ n: 'Finasteride', dose: '1 mg', freq: 'Once daily', dur: '90 days', qty: '90 tablets' }] },", 'meds: ' + rx('MED-MNF-04') + ' },'],
  ["meds: [{ n: 'Finasteride', dose: '1 mg', freq: 'Once daily', dur: '90 days', qty: '90 tablets' }] }\n];", 'meds: ' + rx('MED-MNF-04') + ' }\n];'],
  ["meds: [{ n: 'Orlistat', dose: '120 mg', freq: 'Three times daily with meals', dur: '30 days', qty: '90 capsules' }] },", 'meds: ' + rx('MED-ORL-02') + ' },'],
  ["meds: [{ n: 'Tadalafil', dose: '5 mg', freq: 'Once daily', dur: '90 days', qty: '90 tablets' }] },", 'meds: ' + rx('MED-TDL-07') + ' },'],
  ["meds: [\n      { n: 'Finasteride', dose: '1 mg', freq: 'Once daily', dur: '90 days', qty: '90 tablets' },\n      { n: 'Minoxidil 5% solution', dose: '1 ml', freq: 'Twice daily', dur: '90 days', qty: '3 bottles' }\n    ] },", 'meds: ' + rx('MED-MNF-04') + ' },'],
  // A multivitamin is not a pharmacy product, so this sample prescription is removed.
  ["  { id: 'RX-2022', n: 'Pooja Bhat', i: 'PB', age: 30, sex: 'Female', pid: 'SG-10287', date: '28 Oct 2026', st: 5, tab: 'done',\n    dx: 'Low libido, follow-up after counselling',\n    meds: [{ n: 'Multivitamin with zinc', dose: '1 tablet', freq: 'Once daily', dur: '30 days', qty: '30 tablets' }] },\n", ''],
  ["    this.scrollTo = null;\n    this.listY = 0;\n  }\n",
   "    this.scrollTo = null;\n    this.listY = 0;\n" +
   "    var wanted = new URLSearchParams(location.search).get('patient');\n" +
   "    SugaLink.applyToPrescriptions(RX);\n" +
   "    var hit = RX.filter(function (r) { return r.n === wanted; })[0];\n" +
   "    if (hit) { this.state.tab = hit.tab; this.state.sel = hit.id; this.state.prev = true; }\n" +
   "  }\n" + LIVE],
  ["    var tabs = TABS.map(", "    SugaLink.applyToPrescriptions(RX);\n    var tabs = TABS.map("],
  ["      tabs: tabs, rows: rows, p: p, listNote: note,",
   "      tabs: tabs, rows: rows, p: p, listNote: note,\n      print: function () { window.print(); },"],
  ['<button type="button" class="btn2 sm">Download PDF</button>', '<button type="button" class="btn2 sm" onClick="{{print}}">Download PDF</button>'],
  ['<button type="button" class="btn2 sm">Print</button>', '<button type="button" class="btn2 sm" onClick="{{print}}">Print</button>']
]);

// Messages: live conversation with the signed-in patient; prescription button opens the patient
edit('doctor/messages.html', [
  ["  componentDidMount() { this.sync(); }", "  componentDidMount() { var self = this; window.addEventListener('suga_link_updated', function () { self.forceUpdate(); }); this.sync(); }"],
  ["    var self = this;\n    var s = this.state;\n    var unreadTotal = 0;", "    SugaLink.mergeConversation(CONVOS);\n    var self = this;\n    var s = this.state;\n    var unreadTotal = 0;"],
  ["      var th = s.threads[c.id];", "      var th = c.live ? c.thread : s.threads[c.id];"],
  ["n: c.n, i: c.i, time: th.length > c.thread.length ? lastMsg.time : c.time,", "n: c.n, i: c.i, time: c.live ? (lastMsg.time || c.time) : (th.length > c.thread.length ? lastMsg.time : c.time),"],
  ["    var msgs = s.threads[cur.id].map(", "    var msgs = (cur.live ? cur.thread : s.threads[cur.id]).map("],
  ["        var t = Object.assign({}, s.threads);", "        if (cur.live) { SugaLink.sendDoctorMessage(text); self.setState({ draft: '' }); return; }\n        var t = Object.assign({}, s.threads);"],
  ["      convos: convos, cur: cur,", "      prescribe: function () { " + openDash('cur.n') + " },\n      convos: convos, cur: cur,"],
  ['<button type="button" class="btn sm">', '<button type="button" class="btn sm" onClick="{{prescribe}}">']
]);

// ------------------------------------------------------------------ Pharmacy
['index', 'pharmacy', 'shipping'].forEach(p => edit('pharmacy/' + p + '.html', [
  ['<script src="js/data.js"></script>',
   '<script src="../coordinator/coordinator-data.js"></script>\n  <script src="js/data.js"></script>\n  <script src="../shared/suga-link.js"></script>']
]));

// ------------------------------------------------------------------ Coordinator
edit('coordinator/index.html', [
  ['<script src="coordinator-data.js"></script>',
   '<script src="coordinator-data.js"></script>\n<script src="../pharmacy/js/data.js"></script>\n<script src="../shared/suga-link.js"></script>'],
  ["  // ---- Navigation & Scroll-Spy ----",
   "  // Refresh when another portal changes shared data\n" +
   "  window.addEventListener(\"storage\", () => { if (Store.getAuthSession().isLoggedIn) renderAll(); });\n\n" +
   "  // ---- Navigation & Scroll-Spy ----"]
]);

// ------------------------------------------------------------------ User
const USER_SCRIPTS = '<script src="../coordinator/coordinator-data.js"></script>\n  <script src="../pharmacy/js/data.js"></script>\n  <script src="../shared/suga-link.js"></script>\n  ';
edit('user/consult.html', [['<script src="consult.js?v=14"></script>', USER_SCRIPTS + '<script src="consult.js?v=14"></script>']]);
edit('user/dashboard.html', [['<script src="app.js?v=27"></script>', USER_SCRIPTS + '<script src="app.js?v=27"></script>']]);
edit('user/dashboard.js', [
  ["status: c.status || 'Under review', cls: 'is-review',", "status: SugaLink.consultStatus(c.id).text, cls: SugaLink.consultStatus(c.id).cls,"],
  ["  $('orderList').innerHTML = ORDERS.map((o) => {",
   "  const REAL_ORDERS = SugaLink.userOrders();\n" +
   "  $('orderList').innerHTML = REAL_ORDERS.map((o) =>\n" +
   "    '<div class=\"dash-order\"><div><strong>#' + esc(o.id) + ' &middot; ' + esc(o.itemsText) + '</strong><span>' + o.date + ' &middot; ' + esc(o.area) + '</span></div>' +\n" +
   "    '<div class=\"dash-order-right\"><span class=\"dash-chip ' + (o.delivered ? 'is-done' : 'is-review') + '\">' + esc(o.status) + '</span><span class=\"dash-order-total\">' + money(o.total) + '</span>' +\n" +
   "    (o.canPay ? '<button type=\"button\" class=\"dash-link\" data-pay=\"' + esc(o.rxId) + '\">Pay now</button>' : '') + '</div></div>').join('') + ORDERS.map((o) => {"],
  ["    const b = e.target.closest('[data-reorder]');",
   "    const pay = e.target.closest('[data-pay]');\n" +
   "    if (pay && SugaLink.payOrder(pay.dataset.pay)) { showToast('Payment received'); setTimeout(() => location.reload(), 700); return; }\n" +
   "    const b = e.target.closest('[data-reorder]');"],
  ["  $('statOrders').textContent = ORDERS.length;", "  $('statOrders').textContent = ORDERS.length + REAL_ORDERS.length;"],
  ["    msgs.push({ who: 'You', me: true, text });", "    msgs.push({ who: 'You', me: true, text, time: SugaLink.clock() });"],
  ["  window.addEventListener('hashchange',",
   "  window.addEventListener('storage', (e) => {\n" +
   "    if (e.key === 'suga_msgs') paintMsgs();\n" +
   "    if (e.key === 'suga_link_v1' && !document.activeElement.matches('input, textarea, select')) location.reload();\n" +
   "  });\n" +
   "  window.addEventListener('hashchange',"]
]);

require('./editor-edits.js')(edit);
require('./fix-edits.js')(edit, out);

fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html>\n<meta charset="utf-8">\n<meta http-equiv="refresh" content="0; url=user/">\n<title>Suga.health</title>\n');
fs.writeFileSync(path.join(out, 'vercel.json'), JSON.stringify({ cleanUrls: false, trailingSlash: true }, null, 2) + '\n');
console.log('built');
