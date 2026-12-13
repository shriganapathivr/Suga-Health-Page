// Doctor portal: sign-in guard, data loading, live updates and the five approved pages.
import { useEffect, useState } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useLive } from '../lib/live.js';
import { usePageStyle, useTitle } from '../lib/PageStyle.jsx';
import { useDC } from './dc.js';
import { loadDoctorData } from './link.js';
import { DC_SHARED, setDoctor, closeBell } from './shared.js';
import { setNavigate } from './nav.js';
import StaffLogin from '../staff/StaffLogin.jsx';
import sharedCss from './shared.css?raw';

import IndexView, { fonts } from './pages/index.view.jsx';
import IndexLogic from './pages/index.logic.js';
import indexCss from './pages/index.css?raw';
import RequestsView from './pages/requests.view.jsx';
import RequestsLogic from './pages/requests.logic.js';
import requestsCss from './pages/requests.css?raw';
import PatientsView from './pages/patients.view.jsx';
import PatientsLogic from './pages/patients.logic.js';
import patientsCss from './pages/patients.css?raw';
import PrescriptionsView from './pages/prescriptions.view.jsx';
import PrescriptionsLogic from './pages/prescriptions.logic.js';
import prescriptionsCss from './pages/prescriptions.css?raw';
import MessagesView from './pages/messages.view.jsx';
import MessagesLogic from './pages/messages.logic.js';
import messagesCss from './pages/messages.css?raw';

const PAGES = {
  index: { View: IndexView, Logic: IndexLogic, css: indexCss, title: 'Suga.Health Dashboard' },
  requests: { View: RequestsView, Logic: RequestsLogic, css: requestsCss, title: 'Suga.Health Requests' },
  patients: { View: PatientsView, Logic: PatientsLogic, css: patientsCss, title: 'Suga.Health Patients' },
  prescriptions: { View: PrescriptionsView, Logic: PrescriptionsLogic, css: prescriptionsCss, title: 'Suga.Health Prescriptions' },
  messages: { View: MessagesView, Logic: MessagesLogic, css: messagesCss, title: 'Suga.Health Messages' }
};

function DoctorPage({ name }) {
  const { View, Logic, css, title } = PAGES[name];
  usePageStyle(css + '\n' + sharedCss, { id: 'doctor-' + name, fonts });
  useTitle(title);
  const v = useDC(Logic, DC_SHARED);
  return <View v={v} />;
}

// Signed in and data loaded, or sent to the sign-in page.
function Guarded({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const me = await api.get('/auth/staff/doctor/me');
        if (!me.staff) {
          if (alive) navigate('/doctor/login?next=' + encodeURIComponent(location.pathname + location.search), { replace: true });
          return;
        }
        setDoctor(me.staff);
        await loadDoctorData();
        if (alive) setReady(true);
      } catch (e) {
        if (!alive) return;
        if (e.status === 401) navigate('/doctor/login?next=' + encodeURIComponent(location.pathname + location.search), { replace: true });
        else setError(e.message);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLive(['patients', 'orders', 'prescriptions', 'messages', 'escalations', 'inventory'], () => {
    loadDoctorData().catch((e) => { if (e.status === 401) navigate('/doctor/login', { replace: true }); });
  });

  if (error) return <p style={{ fontFamily: 'Inter, system-ui, sans-serif', padding: 24 }} role="alert">{error}</p>;
  return ready ? children : null;
}

export default function DoctorApp() {
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => { setNavigate((to) => navigate(to)); }, [navigate]);
  useEffect(() => { closeBell(); window.scrollTo(0, 0); }, [location.pathname]);

  // The pages' own links are plain <a href> (as approved); move between them without reloading.
  const onClickCapture = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const href = a.getAttribute('href');
    if (!href || !href.startsWith('/doctor')) return;
    e.preventDefault();
    navigate(href);
  };

  // A new ?patient= opens a fresh page, exactly like following a link to it did before.
  const key = location.pathname + location.search;
  return (
    <div onClickCapture={onClickCapture} style={{ display: 'contents' }}>
      <Routes>
        <Route path="login" element={<StaffLogin portal="doctor" />} />
        <Route path="*" element={
          <Guarded>
            <Routes>
              <Route path="requests" element={<DoctorPage key={key} name="requests" />} />
              <Route path="patients" element={<DoctorPage key={key} name="patients" />} />
              <Route path="prescriptions" element={<DoctorPage key={key} name="prescriptions" />} />
              <Route path="messages" element={<DoctorPage key={key} name="messages" />} />
              <Route path="*" element={<DoctorPage key={key} name="index" />} />
            </Routes>
          </Guarded>
        } />
      </Routes>
    </div>
  );
}
