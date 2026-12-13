import 'dotenv/config';
import { createApp } from './app.js';

if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  console.error('Set SESSION_SECRET to a random string of at least 32 characters.');
  process.exit(1);
}
const port = Number(process.env.PORT) || 4000;
createApp().listen(port, () => console.log(`suga.health API on http://localhost:${port}`));
