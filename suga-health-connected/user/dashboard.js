// Account dashboard (front-end demo: data is kept in this browser's localStorage)
(function () {
  // Only signed-in visitors can see this page
  if (typeof getUser !== 'function' || !getUser()) {
    try { sessionStorage.setItem('suga_next', 'dashboard.html' + (location.hash || '')); } catch (e) { /* ignore */ }
    window.location.replace('index.html?login=1');
    return;
  }

  const CATALOG = {
    glp1: { id: 'glp1', name: 'GLP-1 Body Program', sub: 'Semaglutide · monthly plan', price: 11999, unit: '/mo', img: 'assets/glp1_pens.webp', area: 'Weight Loss' },
    hair: { id: 'hair', name: 'Custom Hair Regrowth Formulation', sub: 'Minoxidil & Finasteride compound · monthly', price: 1599, unit: '/mo', img: 'assets/products/hairloss_image_1.webp', area: 'Hair Growth' },
    kit:  { id: 'kit',  name: 'Discreet Sexual Health Kit', sub: 'Plain-box packaging · per dose', price: 149, unit: '/dose', img: 'assets/products/sexualhealth_image_3.webp', area: 'Sexual Health' }
  };
  // Visits started from the "Start consultation" flow come first, then sample entries
  // Only this account's own consultations (several people can use one browser in the demo)
  const stored = SugaLink.myConsults();
  const MINE = stored.map((c) => ({ id: c.id, area: c.area, date: c.date, status: SugaLink.consultStatus(c.id).text, cls: SugaLink.consultStatus(c.id).cls, medicine: c.medicine }));
  const CONSULTS = MINE;
  const ORDERS = [];
  const TABS = {
    overview: ['Overview', 'Your care at a glance.'],
    consultations: ['Consultations', 'Every consultation you have started.'],
    orders: ['Orders', 'Your past and current deliveries.'],
    cart: ['Cart', 'Programs waiting for checkout.'],
    messages: ['Messages', 'Talk to your care team.'],
    profile: ['Profile', 'Keep your details up to date.'],
    settings: ['Settings', 'Notifications, privacy and your account.']
  };

  const $ = (id) => document.getElementById(id);
  const money = (n) => '₹' + n.toLocaleString('en-IN');
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; } };
  const write = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage unavailable */ } };

  // ---------- user header ----------
  function paintUser() {
    const u = getUser() || {};
    const name = u.name || 'Guest';
    $('dashName').textContent = name;
    $('dashPhone').textContent = u.phone ? '+91 ' + u.phone : 'Signed in';
    $('dashAvatar').textContent = name.trim().charAt(0).toUpperCase() || 'G';
    $('dashWelcome').textContent = 'Welcome back, ' + name.trim().split(' ')[0];
  }

  // ---------- tabs ----------
  const navBtns = Array.from(document.querySelectorAll('.dash-nav-btn'));
  const panels = Array.from(document.querySelectorAll('.dash-panel'));
  function showTab(key) {
    if (!TABS[key]) key = 'overview';
    navBtns.forEach((b) => { const on = b.dataset.tab === key; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });
    panels.forEach((p) => p.classList.toggle('is-active', p.id === 'tab-' + key));
    $('dashTitle').textContent = TABS[key][0];
    $('dashSub').textContent = TABS[key][1];
    if (location.hash !== '#' + key) history.replaceState(null, '', '#' + key);
    if (key === 'messages') { const t = $('msgThread'); t.scrollTop = t.scrollHeight; }
  }
  navBtns.forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) showTab(go.dataset.go);
  });

  // ---------- cart ----------
  const getCart = () => read('suga_cart', []);
  const setCart = (c) => { write('suga_cart', c); paintCart(); };
  function addToCart(id, qty) {
    const cart = getCart();
    const row = cart.find((r) => r.id === id);
    if (row) row.qty += qty || 1; else cart.push({ id, qty: qty || 1 });
    setCart(cart);
    showToast(CATALOG[id].name + ' added to your cart');
  }
  function paintCart() {
    const cart = getCart().filter((r) => CATALOG[r.id]);
    const count = cart.reduce((n, r) => n + r.qty, 0);
    const badge = $('dashCartBadge');
    badge.textContent = count;
    badge.hidden = count === 0;
    $('statCart').textContent = count;

    const list = $('cartList');
    if (!cart.length) {
      list.innerHTML = '<div class="dash-empty"><strong>Your cart is empty</strong>Add a program from your overview, or start a consultation so a clinician can recommend one.<br><button type="button" class="dash-primary" data-go="overview">Browse programs</button></div>';
    } else {
      list.innerHTML = cart.map((r) => {
        const p = CATALOG[r.id];
        return '<div class="dash-cart-row" data-id="' + r.id + '">' +
          '<img src="' + p.img + '" alt="">' +
          '<div><strong>' + esc(p.name) + '</strong><span class="sub">' + esc(p.sub) + '</span></div>' +
          '<div class="dash-qty"><button type="button" data-act="dec" aria-label="Decrease">&minus;</button><b>' + r.qty + '</b><button type="button" data-act="inc" aria-label="Increase">+</button></div>' +
          '<div class="dash-line"><strong>' + money(p.price * r.qty) + '</strong><button type="button" class="dash-remove" data-act="remove">Remove</button></div>' +
          '</div>';
      }).join('');
    }
    const subtotal = cart.reduce((n, r) => n + CATALOG[r.id].price * r.qty, 0);
    $('cartSubtotal').textContent = money(subtotal);
    $('cartTotal').textContent = money(subtotal);
    $('cartCheckout').disabled = !cart.length;
    $('cartCheckout').style.opacity = cart.length ? '1' : '0.5';
  }
  $('cartList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const id = btn.closest('.dash-cart-row').dataset.id;
    let cart = getCart();
    const row = cart.find((r) => r.id === id);
    if (!row) return;
    if (btn.dataset.act === 'inc') row.qty += 1;
    if (btn.dataset.act === 'dec') row.qty = Math.max(1, row.qty - 1);
    if (btn.dataset.act === 'remove') cart = cart.filter((r) => r.id !== id);
    setCart(cart);
  });
  $('cartCheckout').addEventListener('click', () => {
    showToast('Checkout opens once your clinician approves your prescription.');
  });

  // ---------- catalog, consultations, orders ----------
  $('dashCatalog').innerHTML = Object.values(CATALOG).map((p) =>
    '<div class="dash-item"><img src="' + p.img + '" alt="" loading="lazy"><div class="dash-item-body">' +
    '<strong>' + esc(p.name) + '</strong><span>' + esc(p.sub) + '</span>' +
    '<div class="dash-price">From ' + money(p.price) + ' <small>' + p.unit + '</small></div>' +
    '<button type="button" class="dash-add" data-add="' + p.id + '">Add to cart</button></div></div>').join('');
  $('dashCatalog').addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (b) addToCart(b.dataset.add, 1);
  });

  $('consultRows').innerHTML = (CONSULTS.length ? '' : '<tr><td colspan="5"><div class="dash-empty"><strong>No consultations yet</strong>Start a consultation and it will appear here.</div></td></tr>') + CONSULTS.map((c) =>
    '<tr><td><strong>' + c.id + '</strong></td><td>' + c.area + '</td><td>' + c.date + '</td>' +
    '<td><span class="dash-chip ' + c.cls + '">' + c.status + '</span></td>' +
    '<td><button type="button" class="dash-link" data-go="messages">Message care team</button></td></tr>').join('');

  const REAL_ORDERS = SugaLink.userOrders();
  $('orderList').innerHTML = (REAL_ORDERS.length || ORDERS.length ? '' : '<div class="dash-empty"><strong>No orders yet</strong>Your orders appear here once your clinician sends a prescription.</div>') + REAL_ORDERS.map((o) =>
    '<div class="dash-order"><div><strong>#' + esc(o.id) + ' &middot; ' + esc(o.itemsText) + '</strong><span>' + o.date + ' &middot; ' + esc(o.area) + '</span></div>' +
    '<div class="dash-order-right"><span class="dash-chip ' + (o.delivered ? 'is-done' : 'is-review') + '">' + esc(o.status) + '</span><span class="dash-order-total">' + money(o.total) + '</span>' +
    (o.canPay ? '<button type="button" class="dash-link" data-pay="' + esc(o.rxId) + '">Pay now</button>' : '') + '</div></div>').join('') + ORDERS.map((o) => {
    const p = CATALOG[o.item];
    return '<div class="dash-order"><div><strong>' + o.id + ' &middot; ' + esc(p.name) + ' &times; ' + o.qty + '</strong><span>' + o.date + ' &middot; ' + esc(p.area) + '</span></div>' +
      '<div class="dash-order-right"><span class="dash-chip is-done">' + o.status + '</span><span class="dash-order-total">' + money(p.price * o.qty) + '</span>' +
      '<button type="button" class="dash-link" data-reorder="' + o.item + '">Reorder</button></div></div>';
  }).join('');
  $('orderList').addEventListener('click', (e) => {
    const pay = e.target.closest('[data-pay]');
    if (pay && SugaLink.payOrder(pay.dataset.pay)) { showToast('Payment received'); setTimeout(() => location.reload(), 700); return; }
    const b = e.target.closest('[data-reorder]');
    if (b) { addToCart(b.dataset.reorder, 1); showTab('cart'); }
  });
  $('statOrders').textContent = ORDERS.length + REAL_ORDERS.length;
  const openCount = CONSULTS.filter((c) => c.status === 'Under review' || c.status === 'More info needed').length;
  const statEls = document.querySelectorAll('.dash-stat strong');
  if (statEls[1]) statEls[1].textContent = openCount;

  // ---------- messages ----------
  const welcomeMsg = { who: 'Care team', me: false, text: 'Thanks for completing your intake. A clinician will review it within 24 hours and message you here.' };
  const getMsgs = () => SugaLink.myThread();
  function paintMsgs() {
    $('msgThread').innerHTML = getMsgs().map((m) =>
      '<div class="dash-bubble' + (m.me ? ' is-me' : '') + '"><small>' + esc(m.who) + '</small>' + esc(m.text) +
      (m.link ? ' <a href="' + esc(m.link) + '" target="_blank" rel="noopener">Join video call</a>' : '') +
      (m.file ? ' <a href="' + esc(m.file.data) + '" download="' + esc(m.file.name) + '">Download ' + esc(m.file.name) + '</a>' : '') + '</div>').join('');
    const t = $('msgThread'); t.scrollTop = t.scrollHeight;
  }
  $('msgForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('msgInput');
    const text = input.value.trim();
    if (!text) return;
    const msgs = getMsgs();
    msgs.push({ who: 'You', me: true, text, time: SugaLink.clock() });
    SugaLink.saveMyThread(msgs);
    input.value = '';
    paintMsgs();
    showToast('Message sent to your care team');
  });

  // ---------- profile ----------
  function fillProfile() {
    const u = getUser() || {};
    $('pfName').value = u.name && u.name !== 'Guest' ? u.name : '';
    $('pfPhone').value = u.phone || '';
    $('pfEmail').value = u.email || '';
    $('pfAge').value = u.age || '';
    $('pfDob').value = u.dob || '';
    $('pfGender').value = u.gender || '';
    $('pfAddress').value = u.address || '';
  }
  $('pfPhone').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); });
  $('profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const u = getUser() || {};
    const next = Object.assign({}, u, {
      name: $('pfName').value.trim() || 'Guest',
      phone: $('pfPhone').value.trim(),
      email: $('pfEmail').value.trim(),
      age: $('pfAge').value.trim(),
      dob: $('pfDob').value,
      gender: $('pfGender').value,
      address: $('pfAddress').value.trim()
    });
    write('suga_user', next);
    paintUser();
    showToast('Profile saved');
  });

  // ---------- settings ----------
  const prefs = Object.assign({ replies: true, orders: true, refills: true, offers: false, plainbox: true }, read('suga_settings', {}));
  document.querySelectorAll('[data-set]').forEach((el) => {
    el.checked = !!prefs[el.dataset.set];
    el.addEventListener('change', () => { prefs[el.dataset.set] = el.checked; write('suga_settings', prefs); showToast('Setting saved'); });
  });
  $('setSignOut').addEventListener('click', () => signOut());
  $('setClear').addEventListener('click', () => {
    const mine = SugaLink.myConsults().map((c) => c.id);
    write('suga_consults', read('suga_consults', []).filter((c) => mine.indexOf(c.id) < 0));
    ['suga_cart', SugaLink.myMsgKey()].forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });
    showToast('Saved visits, cart and messages cleared');
    setTimeout(() => location.reload(), 700);
  });

  // ---------- start ----------
  paintUser();
  paintCart();
  paintMsgs();
  fillProfile();
  showTab((location.hash || '').replace('#', '') || 'overview');
  window.addEventListener('storage', (e) => {
    if (e.key === SugaLink.myMsgKey()) paintMsgs();
    if (e.key === 'suga_link_v1' && !document.activeElement.matches('input, textarea, select')) location.reload();
  });
  window.addEventListener('hashchange', () => showTab((location.hash || '').replace('#', '')));
})();
