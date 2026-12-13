// Starts everything for local development: PostgreSQL, the API (port 4000) and the web app (port 5173).
import { spawn } from 'node:child_process';
import net from 'node:net';

const run = (name, cmd, cwd) => {
  const p = spawn(cmd, { cwd, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const tag = (d) => process.stdout.write(d.toString().split('\n').filter(Boolean).map((l) => `[${name}] ${l}`).join('\n') + '\n');
  p.stdout.on('data', tag);
  p.stderr.on('data', tag);
  p.on('exit', (code) => { console.log(`[${name}] exited (${code})`); process.exit(code || 0); });
  return p;
};
const portOpen = (port) => new Promise((res) => {
  const s = net.connect(port, 'localhost', () => { s.end(); res(true); });
  s.on('error', () => res(false));
});

if (!(await portOpen(54329))) {
  run('db', 'node scripts/dev-db.js', 'server');
  while (!(await portOpen(54329))) await new Promise((r) => setTimeout(r, 500));
}
run('api', 'node --watch src/index.js', 'server');
run('web', 'npx vite --port 5173', 'web');
console.log('\nOpen http://localhost:5173/doctor  (sign in: doctor@suga.health / Doctor@2026)\n');
