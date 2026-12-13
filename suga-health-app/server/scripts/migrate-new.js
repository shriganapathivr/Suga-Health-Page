// Creates a migration from the difference between the database and prisma/schema.prisma, then applies it.
// Usage: npm run migrate:new -- <name>      (works in non-interactive terminals, unlike `prisma migrate dev`)
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const name = (process.argv[2] || 'change').replace(/[^a-z0-9_-]/gi, '_');
const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const dir = `prisma/migrations/${stamp}_${name}`;
fs.mkdirSync(dir, { recursive: true });
execSync(`npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script -o ${dir}/migration.sql`, { stdio: 'inherit' });
const sql = fs.readFileSync(`${dir}/migration.sql`, 'utf8');
if (!/\b(CREATE|ALTER|DROP)\b/.test(sql)) { fs.rmSync(dir, { recursive: true }); console.log('No schema changes.'); process.exit(0); }
console.log(sql);
execSync('npx prisma migrate deploy', { stdio: 'inherit' });
execSync('npx prisma generate', { stdio: 'inherit' });
