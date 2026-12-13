// Email + password sign-in for the Doctor and Pharmacy portals, in the User page's login style.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { reconnectLive } from '../lib/live.js';
import { usePageStyle, useTitle } from '../lib/PageStyle.jsx';
import stylesCss from '../user/css/styles.css?raw';
import layoutCss from '../user/css/pc-layout.css?raw';

const PORTALS = {
  doctor: { title: 'Doctor sign in — Suga.health', sub: 'Doctor portal', home: '/doctor', demo: 'doctor@suga.health and Doctor@2026' },
  pharmacy: { title: 'Pharmacy sign in — Suga.health', sub: 'Pharmacy portal', home: '/pharmacy', demo: 'pharmacy@suga.health and Pharmacy@2026' }
};
const PAGE_CSS = `
body { margin: 0; min-height: 100vh; background: #f3f5f6; }
.login-overlay { background: #f3f5f6; backdrop-filter: none; -webkit-backdrop-filter: none; }
.login-sub { font-size: 15px; color: #666; margin: -20px 0 28px; }
.login-eye svg { display: block; }
.login-field { margin-bottom: 22px; text-align: left; }
`;
const FONTS = ['https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap'];

// Only send people back to a page of this portal.
const safeNext = (next, home) => (next && next.startsWith(home) && !next.startsWith('//') && !next.includes('/login') ? next : home);

export default function StaffLogin({ portal }) {
  const p = PORTALS[portal];
  usePageStyle(stylesCss + '\n' + layoutCss + '\n' + PAGE_CSS, { id: 'staff-login', fonts: FONTS });
  useTitle(p.title);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'), p.home);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const emailRef = useRef(null);
  const pwRef = useRef(null);

  // Already signed in: go straight in.
  useEffect(() => {
    api.get(`/auth/staff/${portal}/me`).then((me) => { if (me && me.staff) navigate(next, { replace: true }); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const clean = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) { setErr('Enter a valid email address.'); emailRef.current.focus(); return; }
    if (!password) { setErr('Enter your password.'); pwRef.current.focus(); return; }
    setBusy(true);
    try {
      const r = await api.post('/auth/staff/login', { portal, email: clean, password });
      if (r && r.ok) { reconnectLive(); navigate(next, { replace: true }); return; }
      setErr((r && r.error) || 'That email and password do not match.');
      pwRef.current.focus();
    } catch (ex) {
      setErr(ex.message);
      pwRef.current.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-overlay open" role="main">
      <div className="login-card">
        <img src="/user/assets/suga_logo.webp?v=3" alt="Suga.health" className="login-logo" />
        <h1 className="login-heading">Welcome back</h1>
        <p className="login-sub">{p.sub}</p>

        <form className="login-form" id="staff-login" noValidate onSubmit={submit}>
          <div className="login-field">
            <label className="login-label" htmlFor="email">Email</label>
            <input ref={emailRef} type="email" className="login-input" id="email" autoComplete="username" placeholder="name@suga.health" required
              value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} />
          </div>
          <label className="login-label" htmlFor="password" style={{ textAlign: 'left' }}>Password</label>
          <div className="login-password-row">
            <input ref={pwRef} type={show ? 'text' : 'password'} className="login-input" id="password" autoComplete="current-password" placeholder="Enter your password" required
              value={password} onChange={(e) => { setPassword(e.target.value); setErr(''); }} />
            <button type="button" className="login-eye" id="eye" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"></path><circle cx="12" cy="12" r="3"></circle></svg>
            </button>
          </div>
          <p className="otp-err" id="err" role="alert" hidden={!err}>{err}</p>
          {import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_LOGIN === 'true'
            ? <p className="otp-demo" style={{ marginTop: 14 }}>Demo mode: sign in with {p.demo}.</p>
            : null}
          <button type="submit" className="login-submit" disabled={busy}>
            <span>Sign in</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
          </button>
        </form>
      </div>
    </div>
  );
}
