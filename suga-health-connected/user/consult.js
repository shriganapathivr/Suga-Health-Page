// Suga.health consultation: one single page. Front-end demo: answers are kept in this browser only.
// Question wording is Suga.health's own and should be reviewed by clinicians before real use.
(function () {
  'use strict';

  // ------------------------------------------------------------ data
  var AREAS = {
    'Weight Loss': {
      label: 'Weight loss', title: 'Your weight loss consultation', lead: 'One short form, about 10 minutes. A licensed clinician reads every answer before anything is prescribed.',
      heading: 'About your weight loss', hint: 'A few questions about your goals, so your doctor can choose the right approach.',
      qs: [
        { key: 'interest', q: 'Which treatment type are you interested in?', type: 'single', req: true, options: ['Weekly injection (Semaglutide or Tirzepatide)', 'I want a clinician recommendation'] },
        { key: 'target', q: 'How much weight are you looking to lose?', type: 'single', req: true, options: ['Lose 1–20 kg', 'Lose 21–40 kg', 'Lose 41+ kg', 'Not sure yet'] },
        { key: 'goals', q: 'What do you want to accomplish with Suga.health?', sub: 'Select all that apply.', type: 'multi', options: ['Lose weight', 'Improve my general physical health', 'Improve another health condition', 'Increase confidence about my appearance', 'Increase energy for activities I enjoy', 'Reduce my risk for a condition that a family member has', 'I have another goal not listed above'] },
        { key: 'conditions', q: 'Which conditions are you motivated to improve?', sub: 'Select all that apply.', type: 'multi', options: ['Constant food cravings', 'Obstructive sleep apnea', 'Prediabetes', 'Joint pain', 'Heart disease or high blood pressure or high cholesterol', 'Polycystic ovarian syndrome (PCOS)', 'Liver disease', 'Another condition not listed here'] },
        { key: 'medicine', q: 'Do you have a medicine in mind?', sub: 'Your clinician will confirm the right medicine after reviewing your health history.', type: 'single', req: true, options: ['Semaglutide (weekly injection)', 'Tirzepatide (weekly injection)', 'Not sure yet'] }
      ],
      history: ['Type 2 diabetes', 'High blood pressure', 'Heart disease', 'A thyroid condition, or thyroid cancer in my family', 'Pancreatitis or gallbladder disease', 'Kidney or liver disease', 'Pregnant, planning a pregnancy or breastfeeding', 'None of these'],
      goalWeight: true
    },
    'Hair Growth': {
      label: 'Hair growth', title: 'Your hair growth consultation', lead: 'One short form, about 10 minutes. A licensed clinician reads every answer before anything is prescribed.',
      heading: 'About your hair', hint: 'A few questions about what you are noticing, so your doctor can choose the right treatment.',
      qs: [
        { key: 'pattern', q: 'What are you noticing?', type: 'single', req: true, options: ['A receding hairline', 'Thinning at the crown', 'Overall thinning', 'More shedding than usual'] },
        { key: 'duration', q: 'How long has this been going on?', type: 'single', req: true, options: ['Less than 6 months', '6–12 months', '1–3 years', 'More than 3 years'] },
        { key: 'family', q: 'Does hair loss run in your family?', type: 'single', req: true, options: ['Yes', 'No', 'Not sure'] },
        { key: 'pregnancy', q: 'Are you pregnant, planning a pregnancy or breastfeeding?', sub: 'Some hair loss medicines are not suitable in these situations, so your clinician needs to know.', type: 'single', req: true, options: ['Yes', 'No', 'Not applicable'] },
        { key: 'heart', q: 'Do you have any heart or blood pressure problems?', type: 'single', req: true, options: ['Yes', 'No', 'Not sure'] },
        { key: 'medicine', q: 'Do you have a medicine in mind?', sub: 'Your clinician will confirm the right option after reviewing your health history.', type: 'single', req: true, options: ['Minoxidil 5% topical solution', 'Minoxidil 5% + Finasteride 0.1% topical solution', 'Oral minoxidil', 'Not sure yet'] }
      ],
      history: ['A heart or blood pressure condition', 'Low blood pressure or dizziness', 'Liver or kidney disease', 'A scalp or skin condition', 'Pregnant, planning a pregnancy or breastfeeding', 'None of these']
    },
    'Sexual Health': {
      label: 'Sexual health', title: 'Your sexual health consultation', lead: 'One short, private form, about 10 minutes. A licensed physician reads every answer before anything is prescribed.',
      heading: 'About your sexual health', hint: 'Private questions, seen only by your care team.',
      qs: [
        { key: 'concern', q: 'What would you like help with?', type: 'single', req: true, options: ['Erection difficulty (ED)', 'Premature ejaculation (PE)', 'Both', 'Not sure yet'] },
        { key: 'goal', q: 'How would you like to improve your sex life?', type: 'single', req: true, options: ['Stronger erections', 'Longer-lasting erections', 'Firmer erections, faster', 'All of the above'] },
        { key: 'bedroomGoal', q: 'What are your goals for better sex?', type: 'single', req: true, options: ['Get firm faster', 'Stay firm for longer', 'Both'] },
        { key: 'tried', q: 'How, if ever, have you tried to improve your erections?', type: 'single', req: true, options: ['Never tried medication', 'Tried medications before, but they haven’t worked for me', 'Tried medications before, but want a better option'] },
        { key: 'noTryReason', q: 'What is the main reason you haven’t tried treatment before?', type: 'single', req: true, options: ['Not sure it’ll work', 'Worried about side effects', 'Seems too expensive', 'Didn’t want or need it until now'], showIf: function (a) { return a.tried === 'Never tried medication'; } },
        { key: 'duration', q: 'How long has this been going on?', type: 'single', req: true, options: ['Less than 3 months', '3–12 months', 'More than a year', 'It comes and goes'] },
        { key: 'nitrates', q: 'Do you take nitrate medicines, for example for chest pain?', sub: 'These must not be combined with some treatments, so this is important for your safety.', type: 'single', req: true, options: ['Yes', 'No', 'Not sure'] },
        { key: 'heart', q: 'Do you have any heart, blood pressure or liver conditions?', type: 'single', req: true, options: ['Yes', 'No', 'Not sure'] },
        { key: 'medicine', q: 'Do you have a medicine in mind?', sub: 'Your clinician will confirm the right option after reviewing your health history.', type: 'single', req: true, options: ['Sildenafil 100 mg', 'Tadalafil 20 mg', 'Dapoxetine 30 mg', 'Not sure yet'] }
      ],
      history: ['Heart disease or chest pain', 'Low or high blood pressure', 'A stroke or recent heart attack', 'Liver or kidney disease', 'An eye condition or sudden vision loss', 'A bleeding disorder', 'None of these']
    }
  };
  // Area-specific questions are switched off for now (set to true to bring them back).
  var AREA_QUESTIONS = false;
  var FAMILY = ['Diabetes', 'Heart disease', 'High blood pressure', 'High cholesterol', 'Cancer', 'Thyroid disorder', 'Obesity', 'Hair loss', 'Depression or anxiety', 'None of these'];
  var STATES = ['Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Other'];

  // ------------------------------------------------------------ helpers
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var form = $('cxForm');
  var S = { area: null, sex: '', units: 'metric', fam: [], conds: [], meds: [], algs: [], ans: {}, multi: {} };

  function toast(msg) { var t = $('cxToast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2600); }
  function fieldOf(node) { return node.closest('.cx-field, .cx-consents, .cx-q, .cx-sec'); }
  function setErr(wrap, msg) {
    if (!wrap) return;
    var p = wrap.querySelector('.cx-err');
    wrap.classList.toggle('has-error', !!msg);
    if (p) { p.textContent = msg || ''; p.hidden = !msg; }
  }
  function clearErr(node) { var w = fieldOf(node); if (w) setErr(w, ''); }

  // ------------------------------------------------------------ chips (generic)
  function bindSingle(group, onPick) {
    group.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !group.contains(b)) return;
      [].forEach.call(group.querySelectorAll('button'), function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', String(on)); });
      onPick(b.getAttribute('data-v') || b.getAttribute('data-area'), b);
    });
  }
  function chip(v, extra) { return '<button type="button" class="cx-chip' + (extra || '') + '" data-v="' + esc(v) + '" aria-pressed="false">' + esc(v) + '</button>'; }

  // ------------------------------------------------------------ goal
  function chooseArea(name, fromUrl) {
    if (!AREAS[name]) return;
    var changed = S.area && S.area !== name;
    S.area = name;
    if (changed) { S.ans = {}; S.multi = {}; }
    var cfg = AREAS[name];
    [].forEach.call(document.querySelectorAll('#goalPicker .cx-goal'), function (b) { var on = b.getAttribute('data-area') === name; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
    if (fromUrl) { $('goalPicker').hidden = true; $('goalLocked').hidden = false; $('goalName').textContent = cfg.label; $('hGoal').textContent = 'Your goal'; }
    $('cxTitle').textContent = cfg.title; $('cxLead').textContent = cfg.lead;
    document.title = cfg.label + ' consultation — Suga.health';
    setErr($('sGoal'), '');
    if (AREA_QUESTIONS) buildArea();
    $('goalWeightF').hidden = !cfg.goalWeight;
    chart(); progress();
  }

  function buildArea() {
    var cfg = AREAS[S.area];
    $('sArea').hidden = false;
    $('hArea').textContent = cfg.heading; $('areaHint').textContent = cfg.hint;
    var html = '';
    cfg.qs.forEach(function (q) {
      if (q.showIf && !q.showIf(S.ans)) return;
      html += '<div class="cx-q" data-k="' + q.key + '"><span class="cx-q-lab">' + esc(q.q) + (q.req ? ' <em style="color:#c8102e;font-style:normal">*</em>' : '') + '</span>' + (q.sub ? '<p class="cx-q-sub">' + esc(q.sub) + '</p>' : '') +
        '<div class="' + (q.type === 'multi' ? 'cx-chips-wrap' : 'cx-chips-col') + '" data-type="' + q.type + '">' +
        q.options.map(function (o) {
          var on = q.type === 'multi' ? (S.multi[q.key] || []).indexOf(o) > -1 : S.ans[q.key] === o;
          return '<button type="button" class="cx-chip' + (on ? ' is-on' : '') + '" data-v="' + esc(o) + '" aria-pressed="' + on + '">' + esc(o) + '</button>';
        }).join('') + '</div><p class="cx-err" hidden></p></div>';
    });
    html += '<div class="cx-q" data-k="__history"><span class="cx-q-lab">Do any of these apply to you? <em style="color:#c8102e;font-style:normal">*</em></span><p class="cx-q-sub">Select all that apply.</p><div class="cx-chips-wrap" data-type="multi">' +
      cfg.history.map(function (o) { var on = (S.multi.__history || []).indexOf(o) > -1; return '<button type="button" class="cx-chip' + (on ? ' is-on' : '') + '" data-v="' + esc(o) + '" aria-pressed="' + on + '">' + esc(o) + '</button>'; }).join('') +
      '</div><p class="cx-err" hidden></p></div>';
    $('areaQs').innerHTML = html;
  }

  $('areaQs').addEventListener('click', function (e) {
    var b = e.target.closest('.cx-chip'); if (!b) return;
    var q = b.closest('.cx-q'), key = q.getAttribute('data-k'), v = b.getAttribute('data-v'), type = b.parentNode.getAttribute('data-type');
    if (type === 'multi') {
      var arr = S.multi[key] || [], i = arr.indexOf(v), none = v === 'None of these';
      if (i > -1) arr.splice(i, 1);
      else { if (none) arr = []; else arr = arr.filter(function (x) { return x !== 'None of these'; }); arr.push(v); }
      S.multi[key] = arr;
      [].forEach.call(b.parentNode.children, function (x) { var on = arr.indexOf(x.getAttribute('data-v')) > -1; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
    } else {
      S.ans[key] = v;
      [].forEach.call(b.parentNode.children, function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      if (AREAS[S.area].qs.some(function (z) { return z.showIf; })) { var keep = q.getBoundingClientRect().top; buildArea(); }
    }
    clearErr(q); progress();
  });

  bindSingle($('goalPicker'), function (v) { chooseArea(v, false); });

  // ------------------------------------------------------------ sex / units / family chips
  bindSingle($('sexChips'), function (v) { S.sex = v; clearErr($('sexChips')); chart(); progress(); });
  bindSingle($('unitChips'), function (v) { setUnits(v); });
  $('famChips').innerHTML = FAMILY.map(function (f) { return chip(f); }).join('');
  $('famChips').addEventListener('click', function (e) {
    var b = e.target.closest('.cx-chip'); if (!b) return;
    var v = b.getAttribute('data-v'), i = S.fam.indexOf(v);
    if (i > -1) S.fam.splice(i, 1); else { if (v === 'None of these') S.fam = []; else S.fam = S.fam.filter(function (x) { return x !== 'None of these'; }); S.fam.push(v); }
    [].forEach.call($('famChips').children, function (x) { var on = S.fam.indexOf(x.getAttribute('data-v')) > -1; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
  });
  $('fState').innerHTML += STATES.map(function (s) { return '<option>' + s + '</option>'; }).join('');

  function setUnits(u) {
    S.units = u;
    $('heightMetric').hidden = u !== 'metric'; $('heightImp').hidden = u !== 'imperial';
    $('lWeight').innerHTML = 'Weight (' + (u === 'metric' ? 'kg' : 'lb') + ') <em>*</em>';
    $('lGoalW').innerHTML = 'Goal weight (' + (u === 'metric' ? 'kg' : 'lb') + ') <span>optional</span>';
    $('fKg').placeholder = u === 'metric' ? 'e.g. 84' : 'e.g. 185';
    $('fGoal').placeholder = u === 'metric' ? 'e.g. 72' : 'e.g. 160';
    chart();
  }

  // ------------------------------------------------------------ tag inputs
  function tagInput(inputId, tagsId, list, opts) {
    var input = $(inputId), box = $(tagsId);
    function paint() {
      box.innerHTML = list.map(function (t, i) { return '<span class="cx-tag">' + esc(t) + '<button type="button" data-i="' + i + '" aria-label="Remove ' + esc(t) + '">&times;</button></span>'; }).join('');
      chart(); progress();
    }
    function add(raw) {
      var v = raw.replace(/\s+/g, ' ').trim().replace(/,$/, '').trim(); if (!v) return;
      if (opts && opts.normalise) v = opts.normalise(v);
      if (list.map(function (x) { return x.toLowerCase(); }).indexOf(v.toLowerCase()) === -1) list.push(v);
      input.value = ''; clearErr(input); paint();
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(input.value); } });
    input.addEventListener('blur', function () { add(input.value); });
    box.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; list.splice(+b.getAttribute('data-i'), 1); paint(); });
    return { paint: paint, list: list, input: input, add: add };
  }
  var cond = tagInput('condIn', 'condTags', S.conds);
  var med = tagInput('medIn', 'medTags', S.meds);
  var alg = tagInput('algIn', 'algTags', S.algs, { normalise: function (v) { return /^(no|none|nil|nka|nkda|no allergies|no known allergies)$/i.test(v) ? 'No known allergies' : v; } });
  function noToggle(cbId, tagApi) {
    $(cbId).addEventListener('change', function () {
      var on = this.checked; tagApi.input.disabled = on; if (on) { tagApi.list.length = 0; tagApi.input.value = ''; }
      tagApi.paint(); clearErr(this);
    });
  }
  noToggle('noConds', cond); noToggle('noMeds', med);

  // ------------------------------------------------------------ inputs: clean-up, errors, chart
  $('fPhone').addEventListener('input', function () { this.value = this.value.replace(/[^\d+\s-]/g, '').slice(0, 18); });
  $('fPin').addEventListener('input', function () { this.value = this.value.replace(/\D/g, '').slice(0, 6); });
  ['fName', 'fEmail', 'fPhone', 'fAge', 'fCm', 'fFt', 'fIn', 'fKg', 'fGoal', 'fSurg', 'fFam', 'fNotes', 'fAddr', 'fCity', 'fPin', 'fState', 'c1', 'c2', 'c3'].forEach(function (id) {
    $(id).addEventListener('input', function () { clearErr(this); chart(); progress(); });
    $(id).addEventListener('change', function () { clearErr(this); chart(); progress(); });
  });

  function metrics() {
    var h = 0, w = parseFloat($('fKg').value) || 0;
    if (S.units === 'metric') h = parseFloat($('fCm').value) || 0;
    else { var ft = parseFloat($('fFt').value) || 0, inch = parseFloat($('fIn').value) || 0; h = (ft * 12 + inch) * 2.54; w = w * 0.45359237; }
    return { h: h, w: w };
  }
  function bmiText() {
    var m = metrics(); if (!m.h || !m.w) return '';
    var b = m.w / Math.pow(m.h / 100, 2); if (!isFinite(b) || b < 8 || b > 90) return '';
    var cat = b < 18.5 ? 'Underweight' : b < 25 ? 'Healthy range' : b < 30 ? 'Overweight' : 'Obesity range';
    return b.toFixed(1) + ' · ' + cat;
  }
  function chart() {
    var set = function (k, v) { var d = document.querySelector('[data-c="' + k + '"]'); if (!d) return; d.textContent = v || '—'; d.classList.toggle('is-empty', !v); };
    set('goal', S.area ? AREAS[S.area].label : '');
    set('name', $('fName').value.trim());
    set('contact', [$('fEmail').value.trim(), $('fPhone').value.trim()].filter(Boolean).join(' · '));
    set('agesex', [$('fAge').value ? $('fAge').value + ' yrs' : '', S.sex].filter(Boolean).join(' · '));
    var hw = [];
    if (S.units === 'metric' && $('fCm').value) hw.push($('fCm').value + ' cm');
    if (S.units === 'imperial' && ($('fFt').value || $('fIn').value)) hw.push(($('fFt').value || 0) + ' ft ' + ($('fIn').value || 0) + ' in');
    if ($('fKg').value) hw.push($('fKg').value + (S.units === 'metric' ? ' kg' : ' lb'));
    set('hw', hw.join(' · '));
    set('bmi', bmiText());
    set('conds', $('noConds').checked ? 'None' : S.conds.join(', '));
    set('meds', $('noMeds').checked ? 'None' : S.meds.join(', '));
    set('alg', S.algs.join(', '));
  }

  // ------------------------------------------------------------ progress
  function checks() {
    var out = [];
    out.push(!!S.area);
    out.push($('fName').value.trim().length > 1);
    out.push(/^\S+@\S+\.\S+$/.test($('fEmail').value.trim()));
    out.push($('fPhone').value.replace(/\D/g, '').length >= 10);
    out.push(+$('fAge').value >= 18);
    out.push(!!S.sex);
    var m = metrics(); out.push(m.h > 0 && m.w > 0);
    out.push($('noConds').checked || S.conds.length > 0);
    out.push($('noMeds').checked || S.meds.length > 0);
    out.push(S.algs.length > 0);
    if (S.area && AREA_QUESTIONS) AREAS[S.area].qs.forEach(function (q) { if (q.req && (!q.showIf || q.showIf(S.ans))) out.push(!!S.ans[q.key]); });
    if (S.area && AREA_QUESTIONS) out.push((S.multi.__history || []).length > 0);
    out.push($('c1').checked && $('c2').checked && $('c3').checked);
    return out;
  }
  function progress() {
    var c = checks(), done = c.filter(Boolean).length, pct = Math.round(done / c.length * 100);
    $('cxBar').style.width = pct + '%';
    document.querySelector('.cx-progress').setAttribute('aria-valuenow', pct);
  }

  // ------------------------------------------------------------ submit
  function validate() {
    var errs = [];
    var bad = function (wrap, msg) { setErr(wrap, msg); errs.push(wrap); };
    if (!S.area) bad($('sGoal'), 'Please choose what brings you in today.');
    if ($('fName').value.trim().length < 2) bad(fieldOf($('fName')), 'Enter your full name.');
    if (!/^\S+@\S+\.\S+$/.test($('fEmail').value.trim())) bad(fieldOf($('fEmail')), 'Enter a valid email address.');
    if ($('fPhone').value.replace(/\D/g, '').length < 10) bad(fieldOf($('fPhone')), 'Enter a phone number with at least 10 digits.');
    var age = +$('fAge').value; if (!age) bad(fieldOf($('fAge')), 'Enter your age.'); else if (age < 18) bad(fieldOf($('fAge')), 'You must be 18 or older to start a consultation.');
    if (!S.sex) bad(fieldOf($('sexChips')), 'Choose one.');
    var m = metrics();
    if (!m.h) bad(S.units === 'metric' ? $('heightMetric') : $('heightImp'), 'Enter your height.');
    if (!m.w) bad(fieldOf($('fKg')), 'Enter your weight.');
    if (!$('noConds').checked && !S.conds.length) bad(fieldOf($('condIn')), 'Add a condition, or tick “No current medical conditions”.');
    if (!$('noMeds').checked && !S.meds.length) bad(fieldOf($('medIn')), 'Add a medication, or tick “I do not take any medications”.');
    if (!S.algs.length) bad(fieldOf($('algIn')), 'Add an allergy, or type “no” for no known allergies.');
    if (S.area && AREA_QUESTIONS) {
      AREAS[S.area].qs.forEach(function (q) {
        if (q.req && (!q.showIf || q.showIf(S.ans)) && !S.ans[q.key]) { var w = document.querySelector('.cx-q[data-k="' + q.key + '"]'); if (w) bad(w, 'Please choose one.'); }
      });
      if (!(S.multi.__history || []).length) bad(document.querySelector('.cx-q[data-k="__history"]'), 'Select all that apply, or “None of these”.');
    }
    if (!($('c1').checked && $('c2').checked && $('c3').checked)) bad(document.querySelector('.cx-consents'), 'Please tick all three boxes to continue.');
    return errs;
  }
  // order errors top to bottom on the page
  function firstOf(errs) { return errs.slice().sort(function (a, b) { return a.getBoundingClientRect().top - b.getBoundingClientRect().top; })[0]; }

  function flags() {
    var a = S.ans, f = [];
    if (S.area === 'Hair Growth') {
      if (a.pregnancy === 'Yes') f.push('Finasteride-containing products need extra care around pregnancy, so your clinician will review this first.');
      if (a.heart === 'Yes') f.push('Oral minoxidil needs careful supervision because of possible cardiovascular effects. Your clinician will review this with you.');
    }
    if (S.area === 'Sexual Health') {
      if (a.nitrates === 'Yes') f.push('Sildenafil and Tadalafil must not be combined with nitrate medicines. Your clinician will review this before deciding anything.');
      if (a.heart === 'Yes') f.push('Heart, blood pressure or liver conditions need a careful medical review before any treatment.');
    }
    if (S.area === 'Weight Loss' && (S.multi.__history || []).indexOf('Pregnant, planning a pregnancy or breastfeeding') > -1) f.push('Weight loss medicines are not usually suitable in pregnancy, so your clinician will review this first.');
    return f;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var errs = validate();
    if (errs.length) {
      var first = firstOf(errs); first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      var f = first.querySelector('input:not([type=checkbox]):not([hidden]), textarea, select'); if (f && !f.disabled) setTimeout(function () { try { f.focus({ preventScroll: true }); } catch (x) { /* ignore */ } }, 400);
      $('formErr').textContent = errs.length === 1 ? 'One thing needs your attention above.' : errs.length + ' things need your attention above.'; $('formErr').hidden = false;
      return;
    }
    $('formErr').hidden = true;
    var m = metrics();
    var answers = {
      about: { name: $('fName').value.trim(), age: $('fAge').value, sex: S.sex },
      email: $('fEmail').value.trim(), phone: $('fPhone').value.trim(),
      body: { units: S.units, height: S.units === 'metric' ? $('fCm').value : ($('fFt').value + ' ft ' + $('fIn').value + ' in'), weight: $('fKg').value, bmi: bmiText(), heightCm: Math.round(m.h), weightKg: Math.round(m.w * 10) / 10 },
      goalWeight: $('fGoal').value || '',
      conditions: $('noConds').checked ? ['None'] : S.conds.slice(), surgical: $('fSurg').value.trim(), family: S.fam.slice(), familyNote: $('fFam').value.trim(),
      medications: $('noMeds').checked ? ['None'] : S.meds.slice(), allergies: S.algs.slice(),
      notes: $('fNotes').value.trim(),
      address: { line: $('fAddr').value.trim(), city: $('fCity').value.trim(), state: $('fState').value, pin: $('fPin').value },
      screening: (S.multi.__history || []).slice(), responses: Object.assign({}, S.ans)
    };
    Object.keys(S.multi).forEach(function (k) { if (k !== '__history') answers.responses[k] = S.multi[k].slice(); });
    answers.medicine = S.ans.medicine || '';

    var id = 'C-' + (1000 + Math.floor(Math.random() * 9000));
    var u = {}; try { u = JSON.parse(localStorage.getItem('suga_user') || 'null') || {}; } catch (x) { u = {}; }
    var ad = answers.address;
    var user = Object.assign({}, u, {
      name: answers.about.name, phone: answers.phone, email: answers.email, age: answers.about.age, gender: answers.about.sex,
      address: ad.line ? [ad.line, ad.city, ad.state, ad.pin].filter(Boolean).join(', ') : (u.address || '')
    });
    var list = []; try { list = JSON.parse(localStorage.getItem('suga_consults') || '[]'); } catch (x) { list = []; }
    var d = new Date(), months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    list.unshift({ id: id, area: S.area, date: ('0' + d.getDate()).slice(-2) + ' ' + months[d.getMonth()] + ' ' + d.getFullYear(), status: 'Under review', medicine: answers.medicine, answers: answers });
    try { localStorage.setItem('suga_consults', JSON.stringify(list)); localStorage.setItem('suga_user', JSON.stringify(user)); localStorage.setItem('suga_last_active', String(Date.now())); } catch (x) { /* storage unavailable */ }

    $('cxBar').style.width = '100%';
    $('doneLead').textContent = 'Thank you, ' + answers.about.name.split(' ')[0] + '. Your ' + AREAS[S.area].label.toLowerCase() + ' consultation is with your doctor. You will see updates and messages from your care team on your dashboard.';
    $('doneId').textContent = id;
    var fl = flags(), ul = $('doneFlags');
    ul.innerHTML = fl.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join(''); ul.hidden = !fl.length;
    form.parentNode.hidden = true; $('cxDone').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // ------------------------------------------------------------ start
  var wanted = new URLSearchParams(window.location.search).get('area');
  if (wanted && AREAS[wanted]) chooseArea(wanted, true);
  var known; try { known = JSON.parse(localStorage.getItem('suga_user') || 'null'); } catch (x) { known = null; }
  if (known) { if (known.name && known.name !== 'Guest') $('fName').value = known.name; if (known.email) $('fEmail').value = known.email; if (known.phone) $('fPhone').value = known.phone; if (known.age) $('fAge').value = known.age; }
  setUnits('metric'); chart(); progress();
})();
