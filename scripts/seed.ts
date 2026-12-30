// Rebuilds the demo with two fictional companies. Months are relative to today so the demo never goes stale.
import { writeFileSync } from 'node:fs';
import pg, { OWNER_URL } from '../lib/pg.ts';
import { hashPassword } from '../lib/password.ts';
import { approveMonth, COMPANY_DEFAULTS } from '../lib/store.ts';
import { daysOf, employedOn, weekday } from '../lib/payroll.ts';
import { local, runSql, starter, UPGRADES } from './shared.ts';
import { shiftMonth, thisMonth, today } from '../lib/format.ts';


const now = thisMonth(), previous = shiftMonth(now, -1), oldest = shiftMonth(now, -2);
type Person = [string, string, 'monthly' | 'daily', number, string?];
const companies: { name: string; place: string; color: string; key: string; settings: object; people: Person[] }[] = [
  { name: 'Suryodaya Castings', place: 'Demo Industrial Estate, Shed 14', color: '#9a3412', key: 'suryodaya', settings: {}, people: [
    ['Ramesh Kale', 'Furnace operator', 'monthly', 18000], ['Sunita Pawar', 'Quality checker', 'monthly', 16500],
    ['Imran Shaikh', 'Fitter', 'monthly', 22500], ['Vikas Jadhav', 'Helper', 'daily', 620],
    ['Lata Gaikwad', 'Packing', 'daily', 580], ['Mohan Yelve', 'Loader', 'daily', 600],
    ['Farida Khan', 'Packing', 'daily', 580], ['Dinesh More', 'Moulder', 'daily', 750],
    ['Asha Bhosale', 'Store keeper', 'monthly', 19000], ['Santosh Rane', 'Helper', 'daily', 620, `${previous}-11`]] },
  { name: 'Neelam Garments', place: 'Demo Textile Park, Unit 3', color: '#14532d', key: 'neelam', settings: { otMultiplier: 1.5, weeklyOff: 5, shiftHours: 9 }, people: [
    ['Kavita Rao', 'Line supervisor', 'monthly', 24000], ['Joseph Dsa', 'Cutter', 'daily', 700],
    ['Meena Kumari', 'Tailor', 'daily', 650], ['Salma Begum', 'Tailor', 'daily', 650], ['Arjun Nair', 'Ironing', 'daily', 560]] },
];

const db = new pg.Client({ connectionString: OWNER_URL });
await db.connect();
if (!local && (await db.query("SELECT 1 FROM pg_tables WHERE schemaname = 'public'")).rowCount) {
  console.error('This online database already has data, so nothing was changed. Setup only runs on an empty one.');
  await db.end();
  process.exit(1);
}
const logins: string[] = [];
await db.query('BEGIN');
await runSql(db, ['schema', ...UPGRADES]);
for (const c of companies) {
  const settings = { ...COMPANY_DEFAULTS, ...c.settings };
  const id = (await db.query('INSERT INTO company (name, place, color, settings) VALUES ($1,$2,$3,$4) RETURNING id', [c.name, c.place, c.color, settings])).rows[0].id;
  const adminPassword = starter('demo-admin'), auditorPassword = starter('demo-audit');
  logins.push(`Admin         admin@${c.key}.example   ${adminPassword}`, `Auditor       auditor@${c.key}.example   ${auditorPassword}`);
  const admin = (await db.query(`INSERT INTO app_user (company_id, email, name, password_hash, role) VALUES ($1,$2,'Demo Owner',$3,'admin') RETURNING id`,
    [id, `admin@${c.key}.example`, hashPassword(adminPassword)])).rows[0].id;
  await db.query(`INSERT INTO app_user (company_id, email, name, password_hash, role, access_from, access_to, expires_on)
    VALUES ($1,$2,'Demo Auditor',$3,'auditor',$4,$5,$6)`,
    [id, `auditor@${c.key}.example`, hashPassword(auditorPassword), `${oldest}-01`, daysOf(previous).at(-1), daysOf(shiftMonth(now, 3)).at(-1)]);
  for (const [i, [name, trade, type, rate, joined]] of c.people.entries()) {
    const join = joined ?? `${shiftMonth(now, -14)}-01`;
    const emp = (await db.query('INSERT INTO employee (company_id, code, name, trade, pay_type, phone, joined_on) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
      [id, `W${String(i + 1).padStart(2, '0')}`, name, trade, type, `00000 000${String(i).padStart(2, '0')}`, join])).rows[0].id;
    await db.query('INSERT INTO salary_rate VALUES ($1,$2,$3,$4)', [id, emp, join, rate * 100]);
    for (const month of [oldest, previous, now]) for (const day of daysOf(month)) {
      if (day >= today() || !employedOn({ joined_on: join, left_on: null }, day)) continue;
      const n = (i * 37 + Number(day.slice(8)) * 17 + Number(day.slice(5, 7)) * 5) % 100;
      const mark = weekday(day) === settings.weeklyOff ? 'O' : n < 6 ? 'A' : n < 10 ? 'H' : n < 13 ? 'L' : 'P';
      await db.query('INSERT INTO attendance VALUES ($1,$2,$3,$4,$5)', [id, emp, day, mark, mark === 'P' && n > 88 ? 120 : 0]);
    }
  }
  const run = await approveMonth(db, id, oldest, admin);
  const items = (await db.query('SELECT id, net, detail FROM payroll_item WHERE run_id = $1 ORDER BY id', [run])).rows;
  // One salary is left unpaid on purpose, to show how a difference appears.
  for (const item of items.slice(0, -1)) {
    await db.query(`INSERT INTO payment (company_id, item_id, amount, method, reference, paid_on) VALUES ($1,$2,$3,'Bank transfer',$4,$5)`,
      [id, item.id, item.net, `DEMO-NEFT-${item.id}`, `${previous}-07`]);
  }
  const sum = (f: (d: Record<string, number>) => number) => items.reduce((n, i) => n + f(i.detail), 0);
  for (const [kind, total] of [['PF', sum((d) => d.pf + d.employerPf)], ['ESI', sum((d) => d.esi + d.employerEsi)]] as const) {
    await db.query('INSERT INTO deposit (company_id, run_id, kind, amount, reference, paid_on) VALUES ($1,$2,$3,$4,$5,$6)',
      [id, run, kind, total, `DEMO-${kind}-CHALLAN`, `${previous}-14`]);
  }
}
const ownerPassword = starter('demo-owner');
await db.query("INSERT INTO panel_user (email, name, password_hash) VALUES ('owner@haazri.example', 'Product owner', $1)", [hashPassword(ownerPassword)]);
if (!local) {
  const file = process.env.ONLINE_FILE ?? '.env.online', links: string[] = [];
  for (const [role, name] of [['payroll_app', 'APP_DATABASE_URL'], ['payroll_panel', 'PANEL_DATABASE_URL']]) {
    const password = starter(''), url = new URL(OWNER_URL);
    await db.query(`ALTER ROLE ${role} PASSWORD '${password}'`);
    url.username = role; url.password = password; url.search = '?sslmode=verify-full';
    // The app uses Neon's connection pooler. Setup and upgrades use the direct address.
    if (url.hostname.endsWith('.neon.tech')) url.hostname = url.hostname.replace(/^([^.]+?)(-pooler)?\./, '$1-pooler.');
    links.push(`${name}="${url}"`);
  }
  // Saved before the commit: if the file cannot be written, nothing is set up and no password is lost.
  writeFileSync(file, ['# Private. Never share or upload this file.', ...links, '',
    `# Owner panel   owner@haazri.example   ${ownerPassword}`, ...logins.map((l) => `# ${l}`), ''].join('\n'), { mode: 0o600, flag: 'wx' });
  console.log(`Passwords and database links are saved in ${file}. Copy them to a password manager.`);
}
await db.query('COMMIT');
await db.end();
console.log(`Demo data ready: ${oldest} approved, ${previous} ready to approve, ${now} in progress.`);
