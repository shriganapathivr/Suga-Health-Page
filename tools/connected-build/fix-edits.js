// Fixes from the full audit, plus Doctor and Pharmacy login. Runs after the other edits in build.js.
// New UI pieces reuse each portal's existing classes, colours and fonts.
const fs = require('fs');
const path = require('path');

module.exports = function (edit, out) {
  const read = f => fs.readFileSync(path.join(out, f), 'utf8');
  const write = (f, t) => fs.writeFileSync(path.join(out, f), t);
  // Regex edit that must match exactly `count` times.
  const editRe = (file, re, rep, count) => {
    const text = read(file);
    const n = (text.match(re) || []).length;
    if (n !== count) throw new Error(file + ': expected ' + count + ' matches of ' + re + ', found ' + n);
    write(file, text.replace(re, rep));
  };

  // ---------------------------------------------------------------- Doctor: shared hook in the renderer
  edit('doctor/assets/dc-lite.js', [
    ["      var vals = inst.renderVals ? inst.renderVals() : {};",
     "      var vals = Object.assign({}, window.DC_SHARED ? window.DC_SHARED() : {}, inst.renderVals ? inst.renderVals() : {});"],
    ["    inst.__schedule = function () {",
     "    window.DC_REFRESH = function () { inst.__schedule(); };\n    inst.__schedule = function () {"]
  ]);

  const BELL_PANEL =
    '<sc-if value="{{bell.open}}">\n' +
    '<div class="ntf card" role="dialog" aria-label="Notifications">\n' +
    '<div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px">\n' +
    '<h2 style="margin: 0; font-size: 18px; font-weight: 600">Notifications</h2>\n' +
    '<button type="button" class="ntf-x" aria-label="Close notifications" onClick="{{bell.toggle}}">&times;</button>\n' +
    '</div>\n' +
    '<sc-if value="{{bell.empty}}"><p class="muted" style="margin: 8px 0 4px; font-size: 14px">Nothing needs your attention right now.</p></sc-if>\n' +
    '<button type="button" class="ntf-row" data-for="{{bell.items}}" data-as="n" onClick="{{n.open}}">\n' +
    '<span class="chip {{n.k}}">{{n.tag}}</span>\n' +
    '<span class="ntf-t"><b>{{n.title}}</b><span class="muted">{{n.text}}</span></span>\n' +
    '<span class="muted" style="font-size: 12px; white-space: nowrap">{{n.when}}</span>\n' +
    '</button>\n' +
    '<div class="muted" style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; border-top: 1px solid rgba(26,26,26,0.1); margin-top: 10px; padding-top: 12px; font-size: 13px">\n' +
    '<span>Signed in as {{auth.email}}</span><button type="button" class="ntf-link" onClick="{{auth.signOut}}">Sign out</button>\n' +
    '</div>\n' +
    '</div>\n' +
    '</sc-if>\n';

  ['index', 'requests', 'patients', 'prescriptions', 'messages'].forEach(p => {
    const f = 'doctor/' + p + '.html';
    edit(f, [
      ['<head>', '<head>\n<script src="../shared/staff-auth.js"></script>\n<script>SugaStaffAuth.guard(\'doctor\');</script>'],
      ['<script src="./assets/dc-lite.js"></script>', '<script src="../shared/doctor-shared.js"></script>\n<script src="./assets/dc-lite.js"></script>'],
      ['<div style="font-size: 13px">Online · MBBS, MD</div>',
       '<div style="font-size: 13px">Online · MBBS, MD</div>\n<button type="button" class="ntf-link" onClick="{{auth.signOut}}" style="font-size: 13px; font-weight: 500">Sign out</button>'],
      ['</x-dc>', BELL_PANEL + '</x-dc>']
    ]);
    // Notification bell: real count, opens the panel, red dot only when something is waiting.
    editRe(f, /<button type="button" class="iconbtn" aria-label="Notifications, 3 unread"/g,
      '<button type="button" class="iconbtn" aria-label="{{bell.label}}" aria-expanded="{{bell.open}}" onClick="{{bell.toggle}}"', 2);
    editRe(f, /(<span aria-hidden="true" style="position: absolute; top: \d+px; right: \d+px; width: 9px; height: 9px; border-radius: 999px; background: #FF5252; border: 2px solid #FFFFFF"><\/span>)/g,
      '<sc-if value="{{bell.dot}}">$1</sc-if>', 2);
  });

  // Dashboard: today's date, open by record, escalations, video consult, message this patient
  edit('doctor/index.html', [
    ['>Good morning, Dr. Rao</h1>', '>{{shared.greet}}, Dr. Rao</h1>'],
    ['Friday, 30 October · You have', '{{shared.today}} · You have'],
    ["    var hit = PATIENTS.filter(function (x) { return x.name === wanted; })[0];",
     "    var hit = PATIENTS.filter(function (x) { return x.id === wanted; })[0] || PATIENTS.filter(function (x) { return x.name === wanted; })[0];"],
    ['<button type="button" class="btn">\n<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6"',
     '<button type="button" class="btn" onClick="{{video}}">\n<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6"'],
    ['<a href="messages.html" class="btn2">Message patient</a>', '<a href="messages.html?patient={{p.msgKey}}" class="btn2">Message patient</a>'],
    ['<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">\n<div class="panel vit"',
     '<sc-if value="{{p.hasEsc}}">\n' +
     '<div class="panel" role="alert" style="padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; border: 1.5px solid #FF5252">\n' +
     '<div style="font-size: 15px; font-weight: 600">Escalated by the care coordinator</div>\n' +
     '<div data-for="{{p.esc}}" data-as="e" style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px">\n' +
     '<span class="chip {{e.k}}">{{e.urg}}</span>\n' +
     '<span class="bt" style="flex: 1 1 220px; min-width: 0; font-size: 15px; overflow-wrap: anywhere">{{e.reason}}</span>\n' +
     '<span class="muted" style="font-size: 13px">{{e.when}}</span>\n' +
     '<button type="button" class="btn2 sm" onClick="{{e.ack}}">Acknowledge</button>\n' +
     '</div>\n</div>\n</sc-if>\n' +
     '<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">\n<div class="panel vit"'],
    ["    var p = Object.assign({}, pt, {\n      statusText: c.t, chipClass: c.k,",
     "    var escs = SugaLink.escalationsFor(pt).map(function (e) {\n" +
     "      return { urg: e.urgency.charAt(0).toUpperCase() + e.urgency.slice(1), k: e.urgency === 'normal' ? 'ch-new' : 'ch-alert', reason: e.reason, when: SugaLink.ago(e.createdAt),\n" +
     "        ack: function () { SugaLink.ackEscalation(e.id); self.forceUpdate(); } };\n" +
     "    });\n" +
     "    var p = Object.assign({}, pt, {\n      msgKey: encodeURIComponent(pt.name), esc: escs, hasEsc: escs.length > 0,\n      statusText: c.t, chipClass: c.k,"],
    ["      setDx: function (e) { self.setEdit(pt, { diagnosis: e.target.value }); },\n",
     "      video: function () { var url = SugaLink.startVideo(pt); window.open(url, '_blank', 'noopener'); },\n" +
     "      setDx: function (e) { self.setEdit(pt, { diagnosis: e.target.value }); },\n"]
  ]);

  // Requests: Review opens the exact record (two consultations from one person stay separate)
  edit('doctor/requests.html', [
    ["if (SugaLink.canOpen(r.n)) location.href = 'index.html?patient=' + encodeURIComponent(r.n);",
     "var k = r.key || r.n; if (SugaLink.canOpen(k)) location.href = 'index.html?patient=' + encodeURIComponent(k);"]
  ]);

  // Patients: real patients alongside the samples
  edit('doctor/patients.html', [
    ["    var rows = PTS.filter(function (p) {", "    SugaLink.applyToPatients(PTS);\n    var rows = PTS.filter(function (p) {"]
  ]);

  // Messages: one thread per patient, open a patient's thread directly, attachments and call links
  edit('doctor/messages.html', [
    ["    var threads = {};\n    CONVOS.forEach(function (c) { threads[c.id] = c.thread.slice(); });\n    var read = isPhone() ? {} : { c1: true };\n    this.state = { sel: 'c1', threads: threads, draft: '', open: false,",
     "    SugaLink.mergeConversation(CONVOS);\n" +
     "    var threads = {};\n    CONVOS.forEach(function (c) { threads[c.id] = c.thread.slice(); });\n" +
     "    var wantedP = new URLSearchParams(location.search).get('patient');\n" +
     "    var hitC = CONVOS.filter(function (c) { return wantedP && (c.n === wantedP || c.key === wantedP); })[0];\n" +
     "    var first = hitC ? hitC.id : 'c1';\n" +
     "    var read = isPhone() ? {} : {}; if (!isPhone() || hitC) read[first] = true;\n" +
     "    this.state = { sel: first, threads: threads, draft: '', open: !!hitC,"],
    ["text: m.text, time: m.time, who: m.d ? 'You' : cur.n.split(' ')[0],",
     "text: m.text, time: m.time, who: m.who || (m.d ? 'You' : cur.n.split(' ')[0]),\n" +
     "        file: m.file ? { label: m.file.name + ' · ' + SugaLink.fileSize(m.file.size), data: m.file.data, name: m.file.name } : null, link: m.link || '',"],
    ['padding: 12px 16px; font-size: 15px; line-height: 1.45">{{m.text}}</div>',
     'padding: 12px 16px; font-size: 15px; line-height: 1.45">{{m.text}}' +
     '<sc-if value="{{m.file}}"><br><a href="{{m.file.data}}" download="{{m.file.name}}" style="color: inherit; font-weight: 600; text-decoration: underline">Download {{m.file.label}}</a></sc-if>' +
     '<sc-if value="{{m.link}}"><br><a href="{{m.link}}" target="_blank" rel="noopener" style="color: inherit; font-weight: 600; text-decoration: underline">Join video call</a></sc-if></div>'],
    ["prescribe: function () { if (SugaLink.canOpen(cur.n)) location.href = 'index.html?patient=' + encodeURIComponent(cur.n); },",
     "prescribe: function () { var k = cur.key || cur.n; if (SugaLink.canOpen(k)) location.href = 'index.html?patient=' + encodeURIComponent(k); },"],
    ["if (cur.live) { SugaLink.sendDoctorMessage(text); self.setState({ draft: '' }); return; }",
     "if (cur.live) { SugaLink.sendDoctorMessage(cur.owner, text); self.setState({ draft: '' }); return; }"],
    ['<button type="button" class="iconbtn" aria-label="Attach a file" style="width: 44px; height: 44px">',
     '<button type="button" class="iconbtn" aria-label="Attach a file" onClick="{{attach}}" style="width: 44px; height: 44px">'],
    ["      submit: function (e) {",
     "      attach: function () {\n" +
     "        var inp = document.createElement('input');\n" +
     "        inp.type = 'file';\n" +
     "        inp.onchange = function () {\n" +
     "          SugaLink.readAttachment(inp.files[0], function (file, err) {\n" +
     "            if (err) { alert(err); return; }\n" +
     "            var text = 'Attachment: ' + file.name;\n" +
     "            if (cur.live) {\n" +
     "              if (!SugaLink.sendDoctorMessage(cur.owner, text, { file: file })) alert('There is not enough space in this browser to keep that file.');\n" +
     "              self.forceUpdate(); return;\n" +
     "            }\n" +
     "            var t = Object.assign({}, self.state.threads);\n" +
     "            t[cur.id] = t[cur.id].concat([{ d: true, text: text, time: self.now(), file: file }]);\n" +
     "            self.setState({ threads: t });\n" +
     "          });\n" +
     "        };\n" +
     "        inp.click();\n" +
     "      },\n" +
     "      submit: function (e) {"]
  ]);

  // ---------------------------------------------------------------- Pharmacy
  ['index', 'pharmacy', 'shipping', 'inventory'].forEach(p => edit('pharmacy/' + p + '.html', [
    ['<head>', '<head>\n  <script src="../shared/staff-auth.js"></script>\n  <script>SugaStaffAuth.guard(\'pharmacy\');</script>']
  ]));
  ['index', 'pharmacy'].forEach(p => edit('pharmacy/' + p + '.html', [
    ['<span class="text-[#0D5936] font-semibold text-[10px]">Vault Active</span>',
     '<span class="text-[#0D5936] font-semibold text-[10px]">Vault Active</span>\n        <button type="button" onclick="SugaStaffAuth.signOut(\'pharmacy\')" class="text-[#16171A] font-semibold text-[10px] underline underline-offset-2">Sign out</button>'],
    // "Dispensing Log" from the Shipping page opens the log here
    ['</body>', "<script>if (location.hash === '#activity-logs') window.addEventListener('load', function () { toggleActivityDrawer(); });</script>\n</body>"]
  ]));
  edit('pharmacy/js/app.js', [
    ["    stockDetails.push({ item, med, hasEnough });\n  }\n",
     "    stockDetails.push({ item, med, hasEnough });\n  }\n" +
     "  // Orders from online patients wait for their payment before they can be packed.\n" +
     "  const awaitingPay = !!(window.SugaLink && SugaLink.awaitingPayment(order.id));\n" +
     "  if (awaitingPay) canMoveToDelivery = false;\n"],
    ["${canMoveToDelivery ? 'Verify Stock & Move to Delivery Section' : 'Cannot Move · 0 Stock in Vault (Restock Required)'}",
     "${canMoveToDelivery ? 'Verify Stock & Move to Delivery Section' : (awaitingPay ? 'Awaiting Patient Payment' : 'Cannot Move · 0 Stock in Vault (Restock Required)')}"]
  ]);

  // ---------------------------------------------------------------- Coordinator: no order until a doctor prescribes
  edit('coordinator/coordinator-data.js', [
    ['  const ORDER_STATUSES = [\n    "awaiting_payment",', '  const ORDER_STATUSES = [\n    "awaiting_prescription",\n    "awaiting_payment",'],
    ['      if (!p.orderStatus) p.orderStatus = "awaiting_payment";\n      if (!p.orderId) p.orderId = "ORD-" + String(p.id || "").slice(-4).toUpperCase();',
     '      if (!p.orderStatus) p.orderStatus = "awaiting_prescription";\n      if (!p.orderId && p.orderStatus !== "awaiting_prescription") p.orderId = "ORD-" + String(p.id || "").slice(-4).toUpperCase();'],
    ['      orderId: "ORD-" + ordNum,\n      orderStatus: "awaiting_payment",', '      orderId: "",\n      orderStatus: "awaiting_prescription",'],
    ['      orderId: "ORD-" + (9020 + db.patients.length),\n      orderStatus: "awaiting_payment",', '      orderId: "",\n      orderStatus: "awaiting_prescription",'],
    ['    if (p.orderStatus === "awaiting_payment" || p.orderStatus === "paid") {\n      p.orderStatus = "verifying";',
     '    if (!p.orderId) p.orderId = "ORD-" + (9020 + db.patients.length);\n    if (p.orderStatus === "awaiting_prescription" || p.orderStatus === "awaiting_payment" || p.orderStatus === "paid") {\n      p.orderStatus = "verifying";']
  ]);
  edit('coordinator/index.html', [
    ['orderBadge.textContent = p.orderStatus || "awaiting_payment";', 'orderBadge.textContent = p.orderStatus || "awaiting_prescription";']
  ]);

  // ---------------------------------------------------------------- User
  // "Patient Medical Intake" pointed at a section that does not exist: it now opens the intake form.
  fs.readdirSync(path.join(out, 'user')).filter(f => f.endsWith('.html')).forEach(f => {
    const t = read('user/' + f);
    const n = t.split('href="index.html#after-start"').join('href="consult.html"').split('href="#after-start"').join('href="consult.html"');
    if (n !== t) write('user/' + f, n);
  });
  if (/after-start/.test(fs.readdirSync(path.join(out, 'user')).filter(f => f.endsWith('.html')).map(f => read('user/' + f)).join(''))) throw new Error('after-start link left');

  edit('user/consult.js', [
    [" consultation is with your doctor. We will email ' + answers.email + ' when it has been reviewed.';",
     " consultation is with your doctor. You will see updates and messages from your care team on your dashboard.';"]
  ]);

  edit('user/dashboard.js', [
    ["  let stored = [];\n  try { stored = JSON.parse(localStorage.getItem('suga_consults') || '[]'); } catch (e) { stored = []; }\n",
     "  // Only this account's own consultations (several people can use one browser in the demo)\n  const stored = SugaLink.myConsults();\n"],
    ["  const CONSULTS = MINE.concat([\n    { id: 'C-2041', area: 'Weight Loss', date: '10 Nov 2026', status: 'Under review', cls: 'is-review' },\n    { id: 'C-1987', area: 'Hair Growth', date: '04 Oct 2026', status: 'Approved', cls: 'is-ok' }\n  ]);",
     "  const CONSULTS = MINE;"],
    ["  const ORDERS = [\n    { id: '#SG-10482', date: '02 Nov 2026', item: 'glp1', qty: 1, status: 'Delivered' },\n    { id: '#SG-10391', date: '05 Oct 2026', item: 'hair', qty: 1, status: 'Delivered' }\n  ];",
     "  const ORDERS = [];"],
    ["  $('consultRows').innerHTML = CONSULTS.map((c) =>",
     "  $('consultRows').innerHTML = (CONSULTS.length ? '' : '<tr><td colspan=\"5\"><div class=\"dash-empty\"><strong>No consultations yet</strong>Start a consultation and it will appear here.</div></td></tr>') + CONSULTS.map((c) =>"],
    ["  $('orderList').innerHTML = REAL_ORDERS.map((o) =>",
     "  $('orderList').innerHTML = (REAL_ORDERS.length || ORDERS.length ? '' : '<div class=\"dash-empty\"><strong>No orders yet</strong>Your orders appear here once your clinician sends a prescription.</div>') + REAL_ORDERS.map((o) =>"],
    ["CONSULTS.filter((c) => c.status === 'Under review').length", "CONSULTS.filter((c) => c.status === 'Under review' || c.status === 'More info needed').length"],
    ["  const getMsgs = () => { const m = read('suga_msgs', null); return m || [welcomeMsg]; };", "  const getMsgs = () => SugaLink.myThread();"],
    ["'</small>' + esc(m.text) + '</div>').join('');",
     "'</small>' + esc(m.text) +\n" +
     "      (m.link ? ' <a href=\"' + esc(m.link) + '\" target=\"_blank\" rel=\"noopener\">Join video call</a>' : '') +\n" +
     "      (m.file ? ' <a href=\"' + esc(m.file.data) + '\" download=\"' + esc(m.file.name) + '\">Download ' + esc(m.file.name) + '</a>' : '') + '</div>').join('');"],
    ["    write('suga_msgs', msgs);", "    SugaLink.saveMyThread(msgs);"],
    ["    ['suga_consults', 'suga_cart', 'suga_msgs'].forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });",
     "    const mine = SugaLink.myConsults().map((c) => c.id);\n" +
     "    write('suga_consults', read('suga_consults', []).filter((c) => mine.indexOf(c.id) < 0));\n" +
     "    ['suga_cart', SugaLink.myMsgKey()].forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });"],
    ["    if (e.key === 'suga_msgs') paintMsgs();", "    if (e.key === SugaLink.myMsgKey()) paintMsgs();"]
  ]);

  // ---------------------------------------------------------------- Login pages for Doctor and Pharmacy
  const loginPage = (role, title) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} sign in — Suga.health</title>
  <link rel="stylesheet" href="../user/styles.css?v=23">
  <link rel="stylesheet" href="../user/pc-layout.css?v=37">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <script src="../shared/staff-auth.js"></script>
  <script>if (SugaStaffAuth.current('${role}')) location.replace(SugaStaffAuth.nextPage('${role}'));</script>
  <style>
    body { margin: 0; min-height: 100vh; background: #f3f5f6; }
    .login-overlay { background: #f3f5f6; backdrop-filter: none; -webkit-backdrop-filter: none; }
    .login-sub { font-size: 15px; color: #666; margin: -20px 0 28px; }
    .login-eye svg { display: block; }
    .login-field { margin-bottom: 22px; text-align: left; }
  </style>
</head>
<body>
  <div class="login-overlay open" role="main">
    <div class="login-card">
      <img src="../user/assets/suga_logo.webp?v=3" alt="Suga.health" class="login-logo">
      <h1 class="login-heading">Welcome back</h1>
      <p class="login-sub">${title} portal</p>

      <form class="login-form" id="staff-login" novalidate>
        <div class="login-field">
          <label class="login-label" for="email">Email</label>
          <input type="email" class="login-input" id="email" autocomplete="username" placeholder="name@suga.health" required>
        </div>
        <label class="login-label" for="password" style="text-align: left">Password</label>
        <div class="login-password-row">
          <input type="password" class="login-input" id="password" autocomplete="current-password" placeholder="Enter your password" required>
          <button type="button" class="login-eye" id="eye" aria-label="Show password" aria-pressed="false">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"></path><circle cx="12" cy="12" r="3"></circle></svg>
          </button>
        </div>
        <p class="otp-err" id="err" role="alert" hidden></p>
        <p class="otp-demo" style="margin-top: 14px">Demo mode: sign in with ${role === 'doctor' ? 'doctor@suga.health and Doctor@2026' : 'pharmacy@suga.health and Pharmacy@2026'}.</p>
        <button type="submit" class="login-submit">
          <span>Sign in</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
        </button>
      </form>
    </div>
  </div>
  <script>
    (function () {
      var form = document.getElementById('staff-login');
      var err = document.getElementById('err');
      var pw = document.getElementById('password');
      var eye = document.getElementById('eye');
      eye.addEventListener('click', function () {
        var show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        eye.setAttribute('aria-pressed', String(show));
        eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var res = SugaStaffAuth.signIn('${role}', document.getElementById('email').value, pw.value);
        if (!res.ok) {
          err.textContent = res.error; err.hidden = false;
          document.getElementById(res.field === 'email' ? 'email' : 'password').focus();
          return;
        }
        location.replace(SugaStaffAuth.nextPage('${role}'));
      });
    })();
  </script>
</body>
</html>
`;
  write('doctor/login.html', loginPage('doctor', 'Doctor'));
  write('pharmacy/login.html', loginPage('pharmacy', 'Pharmacy'));
};
