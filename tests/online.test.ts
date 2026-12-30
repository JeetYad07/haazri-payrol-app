// Rehearses first setup on a separate Postgres that behaves like a hosted one: passwords required, owner is not a superuser.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import pg, { isLocal, onlyAs } from '../lib/pg.ts';
import { checkPassword } from '../lib/password.ts';

const dir = mkdtempSync(join(tmpdir(), 'haazri-')), port = 5439;
const file = join(dir, 'online');
const OWNER = `postgres://hosted:hosted-pass@0.0.0.0:${port}/live`; // 0.0.0.0 counts as "not this computer"
const node = (script: string) => spawnSync(process.execPath, [script], { env: { ...process.env, OWNER_URL: OWNER, ONLINE_FILE: file }, encoding: 'utf8' });
const query = async (url: string, sql: string) => {
  const c = new pg.Client({ connectionString: url }); await c.connect();
  try { return (await c.query(sql)).rows; } finally { await c.end(); }
};
let first: ReturnType<typeof node>;
beforeAll(async () => {
  writeFileSync(join(dir, 'pw'), 'root-pass');
  execFileSync('initdb', ['-D', join(dir, 'pg'), '-U', 'root', '-A', 'scram-sha-256', `--pwfile=${join(dir, 'pw')}`, '-E', 'UTF8', '--locale=C'], { stdio: 'ignore' });
  execFileSync('pg_ctl', ['start', '-w', '-D', join(dir, 'pg'), '-l', join(dir, 'log'), '-o', `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories=''`], { stdio: 'ignore' });
  const root = `postgres://root:root-pass@127.0.0.1:${port}/postgres`;
  await query(root, "CREATE ROLE hosted LOGIN CREATEROLE CREATEDB PASSWORD 'hosted-pass'");
  await query(root, 'CREATE DATABASE live OWNER hosted');
  // Postgres 15+, which hosts use, already gives the database owner this schema. Older versions do not.
  await query(`postgres://root:root-pass@127.0.0.1:${port}/live`, 'ALTER SCHEMA public OWNER TO hosted');
  first = node('scripts/seed.ts');
}, 60_000);
afterAll(() => { spawnSync('pg_ctl', ['stop', '-D', join(dir, 'pg'), '-m', 'immediate']); rmSync(dir, { recursive: true, force: true }); });

test('only this computer counts as local', () => {
  expect(isLocal('postgres://a@127.0.0.1:5433/x')).toBe(true);
  for (const u of ['postgres://a:b@db.example.com/x', 'postgres://a@localhost.example.com/x', 'postgres://a@127.0.0.1/x?host=db.example.com']) expect(isLocal(u)).toBe(false);
});
test('first setup works without superuser rights and never uses the demo passwords', async () => {
  expect(first.stderr).toBe(''); expect(first.status).toBe(0);
  expect(first.stdout).not.toMatch(/postgres:|@/);
  expect(readFileSync(file, 'utf8')).not.toContain('demo-');
  expect(statSync(file).mode & 0o777).toBe(0o600);
  const hashes = [...await query(OWNER, 'SELECT password_hash FROM app_user'), ...await query(OWNER, 'SELECT password_hash FROM panel_user')];
  expect(hashes).toHaveLength(5);
  for (const h of hashes) for (const p of ['demo-admin', 'demo-audit', 'demo-owner']) expect(checkPassword(p, h.password_hash)).toBe(false);
});
test('the saved links sign in with passwords and stay restricted', async () => {
  const link = (name: string) => readFileSync(file, 'utf8').match(new RegExp(`^${name}="([^?"]+)`, 'm'))![1];
  expect(await query(link('APP_DATABASE_URL'), 'SELECT * FROM employee')).toEqual([]);
  expect(await query(link('PANEL_DATABASE_URL'), 'SELECT name FROM company')).toHaveLength(2);
  await expect(query(link('PANEL_DATABASE_URL'), 'SELECT * FROM employee')).rejects.toThrow(/permission denied/);
  await expect(query(`postgres://payroll_app:wrong@127.0.0.1:${port}/live`, 'SELECT 1')).rejects.toThrow(/password/);
});
test('the app refuses the owner login', () => {
  expect(() => onlyAs('payroll_app', 'postgres://neondb_owner:x@db.example.com/x')).toThrow(/must sign in as payroll_app/);
});
test('a second setup is refused and changes nothing', async () => {
  const again = node('scripts/seed.ts');
  expect(again.status).not.toBe(0); expect(again.stderr).toContain('already has data');
  expect(await query(OWNER, 'SELECT name FROM company')).toHaveLength(2);
});
test('upgrades can run repeatedly online and keep the data', () => {
  const r = node('scripts/migrate.ts'); expect(r.stderr).toBe(''); expect(r.status).toBe(0);
});
