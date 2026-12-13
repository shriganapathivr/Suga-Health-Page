// Values every doctor page uses in its template: today's date and greeting, the notification bell, sign-out.
// (Port of shared/doctor-shared.js.)
import { SugaLink } from './link.js';
import { nav } from './nav.js';
import { api } from '../lib/api.js';
import { reconnectLive } from '../lib/live.js';

let open = false;
let who = { email: '' };
const refresh = () => window.dispatchEvent(new Event('suga_link_updated'));

export const setDoctor = (d) => { who = d || { email: '' }; };

function today() {
  const d = new Date();
  return d.toLocaleDateString('en-GB', { weekday: 'long' }) + ', ' + d.getDate() + ' ' + d.toLocaleDateString('en-GB', { month: 'long' });
}
function greet() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : (h < 17 ? 'Good afternoon' : 'Good evening');
}
function toggle() { open = !open; refresh(); }

function openItem(n) {
  return () => {
    open = false;
    if (n.kind === 'message') { nav('/doctor/messages?patient=' + encodeURIComponent(n.key)); return; }
    if (n.key && SugaLink.canOpen(n.key)) { nav('/doctor?patient=' + encodeURIComponent(n.key)); return; }
    // An escalation for someone not yet on the doctor's list: reading it acknowledges it.
    if (n.kind === 'escalation') SugaLink.ackEscalation(n.id);
    refresh();
  };
}

export async function signOut() {
  try { await api.post('/auth/staff/doctor/logout'); } catch { /* signed out anyway */ }
  reconnectLive();
  nav('/doctor/login');
}

export function DC_SHARED() {
  const items = SugaLink.bellItems();
  return {
    shared: { today: today(), greet: greet() },
    bell: {
      open, items: items.map((n) => ({ ...n, open: openItem(n) })),
      empty: items.length === 0, dot: items.length > 0,
      label: 'Notifications, ' + items.length + ' unread', toggle
    },
    auth: { email: who.email, signOut }
  };
}

// Close the bell on an outside click or Escape.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if (!open || !(e.target instanceof Element)) return;
    if (e.target.closest('.ntf') || e.target.closest('[aria-label^="Notifications"]')) return;
    open = false;
    refresh();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { open = false; refresh(); } });
}
export const closeBell = () => { open = false; };
