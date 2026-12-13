const { chromium, request } = require('playwright-core');
const B = 'http://localhost:5173/';
const results = []; const ok = (name, cond, extra = '') => results.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''));
(async () => {
  // Arrange: a real patient, checked by the coordinator and marked ready, with an urgent escalation.
  const pat = await request.newContext({ baseURL: B });
  const phone = '9' + String(Date.now()).slice(-9);
  const NAME = 'Kavya ' + ['Iyer','Nair','Pillai','Menon','Rao','Bhat','Shetty','Reddy'][Date.now() % 8] + ' ' + String.fromCharCode(65 + (Date.now() / 1000 | 0) % 26) + String.fromCharCode(65 + (Date.now() / 7 | 0) % 26);
  const answers = { about: { name: NAME, age: '31', sex: 'Female' }, phone, email: 'kavya@example.com',
    body: { units: 'metric', height: '160', weight: '82', bmi: '32.0' }, conditions: ['None'], medications: ['None'], allergies: ['Sulfa'],
    surgical: '', family: [], notes: 'Prefers evenings', address: { line: '2 Lane', city: 'Madurai', state: 'TN', pin: '625001' } };
  const c = await (await pat.post('api/patient/consultations', { data: { area: 'Weight Loss', medicine: 'Tirzepatide', answers } })).json();
  const coord = await request.newContext({ baseURL: B });
  await coord.post('api/auth/staff/login', { data: { portal: 'coordinator', email: 'test.coordinator@suga.health', password: 'demo-pass-0000' } });
  const snap = await (await coord.get('api/coordinator/snapshot')).json();
  const rec = snap.patients.find((p) => p.consultationId === c.consultation.id);
  await coord.patch(`api/coordinator/patients/${rec.id}/intake`, { data: { identityVerified: true } });
  await coord.post(`api/coordinator/patients/${rec.id}/ready`, { data: {} });
  await coord.post('api/coordinator/escalations', { data: { patientId: rec.id, urgency: 'urgent', reason: 'Reports palpitations since yesterday' } });

  const b = await chromium.launch({ channel: 'msedge' });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });

  // Guard: not signed in -> login with next
  await p.goto(B + 'doctor/requests'); await p.waitForURL(/\/doctor\/login/);
  ok('guard sends to login with next', /next=%2Fdoctor%2Frequests/.test(p.url()), p.url());
  await p.fill('#email', 'doctor@suga.health'); await p.fill('#password', 'wrong'); await p.click('.login-submit');
  await p.waitForSelector('#err:not([hidden])');
  ok('wrong password message', (await p.textContent('#err')) === 'That email and password do not match.');
  await p.click('#eye'); ok('show password toggles', (await p.getAttribute('#password', 'type')) === 'text');
  await p.fill('#password', 'Doctor@2026'); await p.click('.login-submit');
  await p.waitForURL(/\/doctor\/requests$/); ok('signed in, back to requested page', true);
  await p.waitForSelector('text=' + NAME);
  ok('real patient on Requests', true);

  // Open from Requests -> dashboard with that patient
  await p.locator('.trow', { hasText: NAME }).locator('button').first().click();
  await p.waitForURL(/\/doctor\?patient=u_/);
  await p.waitForTimeout(500);
  const body = await p.textContent('body');
  ok('patient detail shows BMI and allergy', body.includes('32.0') && body.includes('Sulfa'));
  ok('escalation panel shown', body.includes('Reports palpitations since yesterday'));
  await p.click('button:has-text("Acknowledge")'); await p.waitForTimeout(800);
  const esc = (await (await coord.get('api/coordinator/snapshot')).json()).escalations.find((e) => /palpitations/.test(e.reason));
  ok('acknowledge reaches coordinator', esc && esc.status === 'acknowledged', esc && esc.status);

  // Bell
  await p.locator('button[aria-label^="Notifications"]:visible').first().click();
  await p.waitForSelector('.ntf');
  ok('bell lists the new request', (await p.textContent('.ntf')).includes(NAME));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok('Escape closes bell', !(await p.$('.ntf')));

  // Prescribe: empty diagnosis blocked, then send
  await p.fill('#rxdx', ''); await p.click('button:has-text("Send to pharmacy")'); await p.waitForTimeout(200);
  ok('incomplete prescription blocked', (await p.textContent('body')).includes('Add a diagnosis and at least one medicine'));
  await p.fill('#rxdx', 'Obesity, BMI 32'); await p.click('button:has-text("Save draft")'); await p.waitForTimeout(500);
  ok('draft saved line', /Draft saved at/.test(await p.textContent('body')));
  await p.click('button:has-text("Send to pharmacy")'); await p.waitForTimeout(1200);
  ok('button shows sent', (await p.textContent('body')).includes('Sent to pharmacy'));
  const ph = await request.newContext({ baseURL: B });
  await ph.post('api/auth/staff/login', { data: { portal: 'pharmacy', email: 'pharmacy@suga.health', password: 'Pharmacy@2026' } });
  const orders = (await (await ph.get('api/pharmacy/snapshot')).json()).orders;
  const ord = orders.find((o) => o.patient.name === NAME);
  ok('order reached pharmacy, awaiting payment, Sulfa allergy carried', ord && ord.awaitingPayment && ord.patient.allergies.includes('Sulfa') && ord.patient.conditions === 'Obesity, BMI 32', ord && JSON.stringify(ord.patient));

  // Video
  const [popup] = await Promise.all([ctx.waitForEvent('page'), p.click('button:has-text("Start video consult")')]);
  ok('video opens jitsi room', /^https:\/\/meet\.jit\.si\/SugaHealth-/.test(popup.url()) || popup.url() === 'about:blank', popup.url());
  await popup.close();
  await p.waitForTimeout(600);

  // Messages
  await p.click('a:has-text("Message patient")');
  await p.waitForURL(/\/doctor\/messages\?patient=/);
  await p.waitForTimeout(400);
  const msgBody = await p.textContent('body');
  ok('thread opens with video link message', msgBody.includes('Join the call here'));
  await p.fill('#compose', 'Hello Kavya, your prescription is on its way.');
  await p.click('button[aria-label="Send message"]');
  await p.waitForTimeout(800);
  const th = await (await pat.get('api/patient/messages')).json();
  ok('patient receives doctor message', th.messages.some((m) => m.text === 'Hello Kavya, your prescription is on its way.' && m.who === 'Dr. Ananya Rao'));
  ok('patient received video link', th.messages.some((m) => /^https:\/\/meet\.jit\.si\//.test(m.link)));
  // Patient replies -> appears live for doctor
  await pat.post('api/patient/messages', { data: { text: 'Thank you doctor!' } });
  await p.waitForSelector('text=Thank you doctor!', { timeout: 5000 }).then(() => ok('patient reply appears live (SSE)', true)).catch(() => ok('patient reply appears live (SSE)', false));
  // Attachment
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('button[aria-label="Attach a file"]')]);
  await chooser.setFiles({ name: 'diet-plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await p.waitForTimeout(1000);
  const th2 = await (await pat.get('api/patient/messages')).json();
  ok('attachment delivered', th2.messages.some((m) => m.file && m.file.name === 'diet-plan.pdf'));

  // Prescriptions page lists it
  await p.click('a[href="/doctor/prescriptions"] >> visible=true');
  await p.waitForURL(/\/doctor\/prescriptions$/); await p.waitForTimeout(400);
  ok('prescriptions page lists Kavya', (await p.textContent('body')).includes(NAME));

  // Sign out
  await p.click('a[href="/doctor"] >> visible=true'); await p.waitForTimeout(400);
  await p.click('button:has-text("Sign out") >> visible=true');
  await p.waitForURL(/\/doctor\/login/);
  await p.goto(B + 'doctor'); await p.waitForURL(/\/doctor\/login/);
  ok('signed out and guarded again', true);
  const real = errs.filter((e, i) => !(e.includes('401') && i === errs.findIndex((x) => x.includes('401'))));
  ok('no page errors (one expected 401 from the wrong password)', real.length === 0, real.join(' | '));
  console.log(results.join('\n'));
  console.log(results.filter((r) => r.startsWith('PASS')).length + '/' + results.length);
  await b.close();
})().catch((e) => { console.log(results.join('\n')); console.error(e); process.exit(1); });
