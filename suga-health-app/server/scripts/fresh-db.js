// Recreates a throwaway database (default: suga_parity) with migrations and seed data.
// For tests and screenshot comparisons; never point it at the real database.
import pg from 'pg';
import { execSync } from 'node:child_process';

const name = process.argv[2] || 'suga_parity';
if (!/^suga_(test|parity)\w*$/.test(name)) { console.error('Only suga_test* / suga_parity* databases can be recreated.'); process.exit(1); }
const base = 'postgresql://suga:suga@localhost:54329/';
const admin = new pg.Client({ connectionString: base + 'postgres' });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${name}`);
await admin.end();
const env = { ...process.env, DATABASE_URL: base + name };
execSync('npx prisma migrate deploy', { env, stdio: 'ignore' });
execSync('node prisma/seed.js', { env, stdio: 'ignore' });
console.log('ready:', base + name);
