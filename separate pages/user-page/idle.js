// Silent idle sign-out (front-end only). After 5 minutes with no activity the saved sign-in is removed.
// Nothing is shown to the user. This is a convenience for the demo; real session expiry must be enforced by the server.
(function () {
  'use strict';
  var LIMIT = window.SUGA_IDLE_MS || 5 * 60 * 1000;   // 5 minutes
  var KEY = 'suga_last_active';
  var WRITE_EVERY = 4000;                              // do not write storage on every mouse move
  var lastWrite = 0;

  function signedIn() { try { return !!localStorage.getItem('suga_user'); } catch (e) { return false; } }
  function lastActive() { try { return parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch (e) { return 0; } }
  function touch(force) {
    var now = Date.now();
    if (!force && now - lastWrite < WRITE_EVERY) return;
    lastWrite = now;
    try { localStorage.setItem(KEY, String(now)); } catch (e) { /* storage unavailable */ }
  }

  function expire() {
    try { localStorage.removeItem('suga_user'); localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    var p = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (p === 'dashboard.html') location.replace('index.html');   // account area needs a sign-in
    else if (p !== 'consult.html') location.reload();             // refresh the header to the signed-out state
  }

  function check() {
    if (!signedIn()) return;
    var t = lastActive();
    if (!t) { touch(true); return; }                              // first time this sign-in is seen
    if (Date.now() - t >= LIMIT) expire();
  }

  // a stale sign-in (tab closed or phone asleep for more than the limit) ends as soon as the page opens
  if (signedIn()) { if (lastActive() && Date.now() - lastActive() >= LIMIT) { expire(); return; } touch(true); }

  ['mousemove', 'mousedown', 'keydown', 'scroll', 'wheel', 'touchstart', 'touchmove', 'click', 'input'].forEach(function (ev) {
    window.addEventListener(ev, function () { if (signedIn()) touch(false); }, { passive: true, capture: true });
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  window.addEventListener('focus', check);
  window.addEventListener('pageshow', check);
  window.addEventListener('storage', function (e) {                // signing out in another tab signs this one out too
    if (e.key === 'suga_user' && !e.newValue) {
      var p = (location.pathname.split('/').pop() || '').toLowerCase();
      if (p === 'dashboard.html') location.replace('index.html'); else if (p !== 'consult.html') location.reload();
    }
  });
  setInterval(check, 10000);
})();
