// Brings an existing database up to date without touching its data. The pipeline runs this before each deploy.
import pg, { OWNER_URL } from '../lib/pg.ts';
import { hashPassword } from '../lib/password.ts';
import { local, runSql, starter, UPGRADES } from './shared.ts';
const db = new pg.Client({ connectionString: OWNER_URL });
await db.connect();
await db.query('BEGIN');
await runSql(db, UPGRADES);
if (!(await db.query('SELECT 1 FROM panel_user')).rowCount) {
  const password = starter('demo-owner');
  await db.query("INSERT INTO panel_user (email, name, password_hash) VALUES ('owner@haazri.example', 'Product owner', $1)", [hashPassword(password)]);
  if (!local) console.log(`Owner panel   owner@haazri.example   ${password}`);
}
await db.query('COMMIT');
await db.end();
