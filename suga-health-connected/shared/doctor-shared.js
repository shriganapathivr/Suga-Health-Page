/* doctor-shared.js: values every doctor page can use in its template (dc-lite reads window.DC_SHARED).
   Notification bell, today's date and greeting, and sign-out. Styles reuse the dashboard's own tokens. */
(function (global) {
  'use strict';
  var open = false;
  var refresh = function () { if (global.DC_REFRESH) global.DC_REFRESH(); };

  var css = document.createElement('style');
  css.textContent =
    '.ntf .chip{display:inline-flex;align-items:center;flex:0 0 auto;font-size:12px;font-weight:600;line-height:18px;border-radius:999px;padding:2px 10px;white-space:nowrap;border:1px solid transparent}' +
    '.ntf .ch-new{background:#F8FFA1;border-color:rgba(26,26,26,0.2);color:#1A1A1A}' +
    '.ntf .ch-consult{background:#0B4A8B;border-color:#0B4A8B;color:#FFFFFF}' +
    '.ntf .ch-alert{background:#FF5252;border-color:#FF5252;color:#1A1A1A}' +
    '.ntf-row{display:flex;align-items:flex-start;gap:12px;width:100%;padding:12px 8px;border:none;border-top:1px solid rgba(26,26,26,0.1);background:transparent;color:#1A1A1A;text-align:left;font:inherit;cursor:pointer;border-radius:12px}' +
    '.ntf-row:hover{background:rgba(238,233,228,0.6)}' +
    '.ntf-row:focus-visible,.ntf-x:focus-visible,.ntf-link:focus-visible{outline:2px solid #1A1A1A;outline-offset:2px}' +
    '.ntf-t{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;font-size:14px;line-height:1.4;overflow-wrap:anywhere}' +
    '.ntf-t b{font-weight:600;font-size:15px}' +
    '.ntf-x{flex:0 0 auto;width:40px;height:40px;border-radius:999px;border:1.5px solid rgba(26,26,26,0.3);background:#FFFFFF;color:#1A1A1A;font-size:22px;line-height:1;cursor:pointer}' +
    '.ntf-x:hover{background:#EEE9E4}' +
    '.ntf-link{border:none;background:none;padding:0;color:inherit;font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:2px;cursor:pointer}' +
    '.ntf{font-family:Inter,system-ui,-apple-system,sans-serif;color:#1A1A1A;font-size:15px;line-height:1.5;position:fixed;top:84px;right:24px;z-index:60;width:min(400px,calc(100vw - 32px));max-height:min(72vh,560px);overflow-y:auto;padding:18px;box-shadow:0 18px 48px rgba(26,26,26,0.18)}' +
    '@media (max-width:767px){.ntf{top:72px;right:16px}}';
  document.head.appendChild(css);

  function today() {
    var d = new Date();
    return d.toLocaleDateString('en-GB', { weekday: 'long' }) + ', ' + d.getDate() + ' ' + d.toLocaleDateString('en-GB', { month: 'long' });
  }
  function greet() {
    var h = new Date().getHours();
    return h < 12 ? 'Good morning' : (h < 17 ? 'Good afternoon' : 'Good evening');
  }
  function toggle() { open = !open; refresh(); }

  function openItem(n) {
    return function () {
      open = false;
      if (n.kind === 'message') { location.href = 'messages.html?patient=' + encodeURIComponent(n.key); return; }
      if (n.key && SugaLink.canOpen(n.key)) { location.href = 'index.html?patient=' + encodeURIComponent(n.key); return; }
      // An escalation for someone not yet on the doctor's list: reading it acknowledges it.
      if (n.kind === 'escalation') SugaLink.ackEscalation(n.id);
      refresh();
    };
  }

  global.DC_SHARED = function () {
    var items = global.SugaLink ? SugaLink.bellItems() : [];
    var who = global.SugaStaffAuth ? SugaStaffAuth.current('doctor') : null;
    return {
      shared: { today: today(), greet: greet() },
      bell: {
        open: open, items: items.map(function (n) { return Object.assign({}, n, { open: openItem(n) }); }),
        empty: items.length === 0, dot: items.length > 0,
        label: 'Notifications, ' + items.length + ' unread', toggle: toggle
      },
      auth: { email: who ? who.email : '', signOut: function () { SugaStaffAuth.signOut('doctor'); } }
    };
  };

  document.addEventListener('click', function (e) {
    if (!open) return;
    if (e.target.closest('.ntf') || e.target.closest('[aria-label^="Notifications"]')) return;
    open = false; refresh();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) { open = false; refresh(); } });
  global.addEventListener('suga_link_updated', refresh);
})(window);
