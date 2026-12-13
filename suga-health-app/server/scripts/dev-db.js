// Starts a local PostgreSQL for development (no install needed).
// Data is kept outside OneDrive so syncing never locks the database files.
import EmbeddedPostgres from 'embedded-postgres';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const dir = process.env.SUGA_PGDATA || path.join(process.env.LOCALAPPDATA || os.homedir(), 'suga-health', 'pgdata');
const fresh = !fs.existsSync(path.join(dir, 'PG_VERSION'));
const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'suga', password: 'suga', port: 54329, persistent: true });

if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase('suga');
console.log(`PostgreSQL ready on localhost:54329 (data: ${dir})`);

const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
