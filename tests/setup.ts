// Gives the tests their own database, so they never read or depend on the demo you are using.
import { execFileSync } from 'node:child_process';
import pg from '../lib/pg.ts';
const at = '127.0.0.1:5433', name = `unit_test_${process.pid}`;
const admin = async (sql: string) => {
  const c = new pg.Client({ connectionString: `postgres://owner@${at}/postgres` });
  await c.connect();
  try { await c.query(sql); } finally { await c.end(); }
};
export async function setup() {
  await admin(`CREATE DATABASE ${name}`);
  process.env.OWNER_URL = `postgres://owner@${at}/${name}`;
  process.env.APP_DATABASE_URL = `postgres://payroll_app@${at}/${name}`;
  process.env.PANEL_DATABASE_URL = `postgres://payroll_panel@${at}/${name}`;
  execFileSync(process.execPath, ['scripts/seed.ts'], { env: process.env, stdio: ['ignore', 'ignore', 'inherit'] });
}
export const teardown = () => admin(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
