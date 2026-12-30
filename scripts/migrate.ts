// Brings an existing database up to date without touching its data. The pipeline runs this before each deploy.
import pg, { OWNER_URL } from '../lib/pg.ts';
import { hashPassword } from '../lib/password.ts';
import { local, runSql, UPGRADES } from './shared.ts';
const db = new pg.Client({ connectionString: OWNER_URL });
await db.connect();
await db.query('BEGIN');
await runSql(db, UPGRADES);
if (!(await db.query('SELECT 1 FROM panel_user')).rowCount) {
  if (!local) throw new Error('This online database has not been set up. Run scripts/seed.ts first.');
  await db.query("INSERT INTO panel_user (email, name, password_hash) VALUES ('owner@haazri.example', 'Product owner', $1)", [hashPassword('demo-owner')]);
}
await db.query('COMMIT');
await db.end();
