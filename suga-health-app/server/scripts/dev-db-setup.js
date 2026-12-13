// First-time setup for development: start PostgreSQL, apply migrations, add seed data, then stop.
import { spawn, execSync } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';

if (!fs.existsSync('.env')) fs.copyFileSync('.env.example', '.env');
const open = () => new Promise((res) => { const s = net.connect(54329, 'localhost', () => { s.end(); res(true); }); s.on('error', () => res(false)); });
let db = null;
if (!(await open())) {
  db = spawn('node scripts/dev-db.js', { shell: true, stdio: 'inherit' });
  while (!(await open())) await new Promise((r) => setTimeout(r, 500));
}
execSync('npx prisma migrate deploy', { stdio: 'inherit' });
execSync('node prisma/seed.js', { stdio: 'inherit' });
if (db) db.kill('SIGINT');
console.log('Database ready.');
