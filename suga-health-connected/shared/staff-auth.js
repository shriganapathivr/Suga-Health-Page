/* staff-auth.js: email and password sign-in for the Doctor and Pharmacy portals.
   NOT SECURE: demo accounts checked in the browser only. The React + Node.js version
   replaces this with server-side accounts and hashed passwords. */
(function (global) {
  'use strict';
  var KEY = 'suga_staff_session_v1';
  var HOURS = 12;
  var ACCOUNTS = {
    doctor: { email: 'doctor@suga.health', password: 'Doctor@2026', name: 'Dr. Ananya Rao', home: 'index.html' },
    pharmacy: { email: 'pharmacy@suga.health', password: 'Pharmacy@2026', name: 'Licensed Pharmacist', home: 'index.html' }
  };

  function all() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage unavailable */ } }

  function current(role) {
    var s = all()[role];
    if (!s) return null;
    if (Date.now() - s.at > HOURS * 3600 * 1000) { signOutQuiet(role); return null; }
    return s;
  }
  function signIn(role, email, password) {
    var acct = ACCOUNTS[role];
    var e = String(email || '').trim().toLowerCase();
    if (!acct) return { ok: false, error: 'Unknown portal.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { ok: false, error: 'Enter a valid email address.', field: 'email' };
    if (!password) return { ok: false, error: 'Enter your password.', field: 'password' };
    if (e !== acct.email || password !== acct.password) return { ok: false, error: 'Email or password is incorrect.', field: 'password' };
    var s = all();
    s[role] = { email: e, name: acct.name, at: Date.now() };
    save(s);
    return { ok: true };
  }
  function signOutQuiet(role) { var s = all(); delete s[role]; save(s); }
  function signOut(role) { signOutQuiet(role); global.location.href = 'login.html'; }

  // Put on every protected page: sends visitors who are not signed in to the login page.
  function guard(role) {
    if (current(role)) return;
    var here = global.location.pathname.split('/').pop() + global.location.search + global.location.hash;
    global.location.replace('login.html?next=' + encodeURIComponent(here));
    document.documentElement.style.visibility = 'hidden';
  }
  function nextPage(role) {
    var n = new URLSearchParams(global.location.search).get('next') || '';
    return /^[\w-]+\.html([?#].*)?$/.test(n) && n.indexOf('login.html') !== 0 ? n : ACCOUNTS[role].home;
  }

  global.SugaStaffAuth = { current: current, signIn: signIn, signOut: signOut, guard: guard, nextPage: nextPage, DEMO: ACCOUNTS };
})(window);
