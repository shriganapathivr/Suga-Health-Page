import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';

const DoctorApp = lazy(() => import('./doctor/DoctorApp.jsx'));

// Temporary while the remaining portals are moved over.
function NotYet() {
  return <p style={{ fontFamily: 'Inter, system-ui, sans-serif', padding: 24 }}>This portal is being moved to the new app.</p>;
}

export default function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/doctor/*" element={<DoctorApp />} />
        <Route path="*" element={<NotYet />} />
      </Routes>
    </Suspense>
  );
}
