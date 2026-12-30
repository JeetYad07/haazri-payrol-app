// Runs the browser suites side by side, each group on its own throwaway database. Needs a finished build and Chrome.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
const root = resolve(import.meta.dirname, '..'), at = '127.0.0.1:5433', shots = resolve(root, '.data/screens');
const groups = [{ port: 3101, suites: ['main', 'owner'] }, { port: 3102, suites: ['rates'] }, { port: 3103, suites: ['corrections', 'guessing'] }];
mkdirSync(shots, { recursive: true });
const admin = new pg.Client({ connectionString: `postgres://owner@${at}/postgres` });
await admin.connect();
const run = (args, env) => new Promise((done) => {
  const p = spawn(process.execPath, args, { cwd: root, env: { ...process.env, TZ: 'Asia/Kolkata', ...env } });
  let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => done({ code, out }));
});
let failed = false;
const servers = [];
try {
  for (const g of groups) { g.db = `browser_test_${g.port}`; await admin.query(`DROP DATABASE IF EXISTS ${g.db} WITH (FORCE)`); await admin.query(`CREATE DATABASE ${g.db}`); }
  await Promise.all(groups.map(async (g) => {
    const env = { OWNER_URL: `postgres://owner@${at}/${g.db}`, APP_DATABASE_URL: `postgres://payroll_app@${at}/${g.db}`, PANEL_DATABASE_URL: `postgres://payroll_panel@${at}/${g.db}` };
    const seeded = await run(['scripts/seed.ts'], env);
    if (seeded.code) throw new Error(seeded.out);
    servers.push(spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(g.port)], { cwd: root, env: { ...process.env, ...env }, stdio: 'ignore' }));
    const url = `http://localhost:${g.port}`;
    for (let i = 0; ; i++) {
      if (await fetch(`${url}/health`).then((r) => r.ok, () => false)) break;
      if (i > 100) throw new Error(`Server on ${g.port} did not start`);
      await new Promise((r) => setTimeout(r, 200));
    }
    await Promise.all(g.suites.map(async (s) => {
      const r = await run([`tests/browser/${s}.mjs`, shots], { BASE_URL: url });
      if (r.code) failed = true;
      console.log(`\n${s}\n${r.out.trim()}`);
    }));
  }));
} catch (e) { failed = true; console.error(e); } finally {
  servers.forEach((s) => s.kill());
  for (const g of groups) await admin.query(`DROP DATABASE IF EXISTS ${g.db} WITH (FORCE)`);
  await admin.end();
}
process.exit(failed ? 1 : 0);
