import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/auth.js';
import patientRoutes from './routes/patient.js';
import { coordinator, doctor, pharmacyApi } from './routes/staff.js';
import { optionalPatient, anyStaff } from './auth.js';
import { eventsHandler } from './events.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '3mb' })); // message attachments are up to 1.5 MB (base64)
  app.use(cookieParser());

  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' });
    next();
  });

  // Changes must be JSON: a page on another site cannot send that with the user's cookies (no CORS here).
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.is('application/json')) {
      return res.status(415).json({ error: 'Send JSON.' });
    }
    next();
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/patient', optionalPatient, patientRoutes);
  app.use('/api/coordinator', coordinator);
  app.use('/api/doctor', doctor);
  app.use('/api/pharmacy', pharmacyApi);
  app.get('/api/events', anyStaff, optionalPatient, eventsHandler);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  // Production: the built React app is served from the same origin as the API.
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false }));
    app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too large.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  return app;
}
