// Runs on a temporary database made by setup.ts. Every test rolls back.
import type { Client } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { calculate } from '../lib/payroll.ts';
import pg, { APP_URL, OWNER_URL, PANEL_URL } from '../lib/pg.ts';
import { approveMonth, loadDraft, loadLocked, loadSettings } from '../lib/store.ts';
import { cancelEntry, correct, correctedWorkers } from '../lib/corrections.ts';
import { shiftMonth, thisMonth } from '../lib/format.ts';

const oldest = shiftMonth(thisMonth(), -2), previous = shiftMonth(thisMonth(), -1);
let db: Client;
const as = (id: number) => db.query("SELECT set_config('app.company_id', $1, true)", [String(id)]);
beforeAll(async () => { db = new pg.Client({ connectionString: APP_URL }); await db.connect(); });
beforeEach(() => db.query('BEGIN'));
afterEach(() => db.query('ROLLBACK'));
afterAll(() => db.end());

test('with no company set, nothing is visible', async () => {
  for (const t of ['company', 'employee', 'attendance', 'payroll_item', 'payment']) expect((await db.query(`SELECT 1 FROM ${t}`)).rowCount).toBe(0);
});
test('a company sees only its own rows, even when asking for another', async () => {
  await as(2);
  expect((await db.query('SELECT DISTINCT company_id FROM employee')).rows).toEqual([{ company_id: 2 }]);
  expect((await db.query('SELECT 1 FROM payroll_item WHERE company_id = 1')).rowCount).toBe(0);
});
test('a company cannot write rows for another', async () => {
  await as(2);
  await expect(db.query("INSERT INTO employee (company_id, code, name, trade, pay_type, joined_on) VALUES (1,'X','X','X','daily','2026-01-01')")).rejects.toThrow(/row-level security/);
});
test('password hashes are not readable by the app role', async () => {
  await expect(db.query('SELECT password_hash FROM app_user')).rejects.toThrow(/permission denied/);
});
test('a company admin cannot create another admin', async () => {
  await as(1);
  await expect(db.query("INSERT INTO app_user (company_id, email, name, role, password_hash) VALUES (1,'x@x.example','X','admin','x')")).rejects.toThrow(/row-level security/);
});
test('the owner panel can change its password but not its email', async () => {
  const panel = new pg.Client({ connectionString: PANEL_URL });
  await panel.connect();
  await expect(panel.query('UPDATE panel_user SET password_hash = password_hash')).resolves.toBeTruthy();
  await expect(panel.query('UPDATE panel_user SET email = email')).rejects.toThrow(/permission denied/);
  await panel.end();
});
test.each(['employee', 'salary_rate', 'attendance', 'payroll_run', 'payroll_item', 'payment', 'deposit', 'correction', 'cancellation'])('the owner panel cannot read %s', async (t) => {
  const panel = new pg.Client({ connectionString: PANEL_URL });
  await panel.connect();
  await expect(panel.query(`SELECT 1 FROM ${t}`)).rejects.toThrow(/permission denied/);
  await panel.end();
});
test('a company cannot change PF or ESI rates', async () => {
  await as(1);
  await expect(db.query('UPDATE statutory_rate SET pf_bps = 0')).rejects.toThrow(/permission denied/);
});
test('new PF rates apply from their month, and approved months keep theirs', async () => {
  const owner = new pg.Client({ connectionString: OWNER_URL });
  await owner.connect();
  try {
    await owner.query('BEGIN');
    const locked = await loadLocked(owner, 1, oldest);
    await owner.query('INSERT INTO statutory_rate VALUES ($1, 1000, 1500000, 75, 325, 2100000)', [`${oldest}-01`]);
    await owner.query('INSERT INTO statutory_rate VALUES ($1, 800, 1500000, 75, 325, 2100000)', [`${thisMonth()}-01`]);
    const pf = async (m: string) => (await loadSettings(owner, 1, m)).pfBps;
    expect([await pf(shiftMonth(oldest, -1)), await pf(previous), await pf(thisMonth())]).toEqual([1200, 1000, 800]);
    expect(await loadLocked(owner, 1, oldest)).toEqual(locked);
    expect(locked!.settings.pfBps).toBe(1200);
  } finally { await owner.query('ROLLBACK'); await owner.end(); }
});
test('password guessing is blocked per person and place, and cleared by a correct sign-in', async () => {
  const attempt = async (who: string, ip: string) => (await db.query('SELECT auth_attempt($1, $2) AS ok', [who, ip])).rows[0].ok;
  for (let i = 0; i < 5; i++) expect(await attempt('a@test.example', '1.1.1.1')).toBe(true);
  expect(await attempt('A@test.example', '1.1.1.1')).toBe(false);
  expect(await attempt('a@test.example', '2.2.2.2')).toBe(true);
  expect(await attempt('b@test.example', '1.1.1.1')).toBe(true);
  await db.query("SELECT auth_clear('a@test.example', '1.1.1.1')");
  expect(await attempt('a@test.example', '1.1.1.1')).toBe(true);
  for (let i = 0; i < 18; i++) await attempt('a@test.example', `3.3.3.${i}`);
  expect(await attempt('a@test.example', '9.9.9.9')).toBe(false);
});
test('approved attendance is locked', async () => {
  await as(1);
  await expect(db.query('UPDATE attendance SET mark = $1 WHERE day = $2', ['P', `${oldest}-05`])).rejects.toThrow(/locked/);
});
test.each(['payroll_run', 'payroll_item', 'payment', 'deposit', 'correction', 'cancellation'])('%s cannot be edited or deleted', async (t) => {
  await as(1);
  await expect(db.query(`DELETE FROM ${t}`)).rejects.toThrow(/permission denied/);
});
test('pay cannot be changed inside an approved month', async () => {
  await as(1);
  const id = (await db.query('SELECT id FROM employee LIMIT 1')).rows[0].id;
  await expect(db.query('INSERT INTO salary_rate VALUES (1, $1, $2, 100)', [id, `${oldest}-15`])).rejects.toThrow(/approved month/);
});
test('approval saves exactly the draft figures, and later settings do not alter them', async () => {
  await as(1);
  const user = (await db.query("SELECT id FROM app_user WHERE role = 'admin'")).rows[0].id;
  const month = (await loadLocked(db, 1, previous)) ? null : previous;
  if (!month) throw new Error('Run npm run db:reset first: the ready-to-approve month is already approved.');
  const draft = await loadDraft(db, 1, month);
  await approveMonth(db, 1, month, user);
  await db.query(`UPDATE company SET settings = settings || '{"otMultiplier": 1}'`);
  expect((await loadLocked(db, 1, month))!.rows.map((r) => r.pay)).toEqual(draft.rows.map((r) => r.pay));
});
const adminId = async () => (await db.query("SELECT id FROM app_user WHERE role = 'admin'")).rows[0].id as number;
test('corrections stack, keep the original, and use the rates of that month', async () => {
  await as(1);
  const user = await adminId(), start = (await loadLocked(db, 1, oldest))!;
  const daily = start.rows.find((r) => r.pay.payType === 'daily')!;
  const workers = await correctedWorkers(db, 1, oldest);
  const day = Object.entries(workers.find((w) => w.code === daily.pay.code)!.marks).find(([, m]) => m.mark === 'P' && !m.ot)![0];
  await correct(db, 1, oldest, user, daily.itemId!, { kind: 'attendance', day, mark: 'A', ot: 0 }, 'Was absent');
  let row = (await loadLocked(db, 1, oldest))!.rows.find((r) => r.itemId === daily.itemId)!;
  expect(row.pay.earned).toBe(daily.pay.earned - daily.pay.rate);
  expect(row.pay.net).toBe(row.pay.gross - row.pay.pf - row.pay.esi);
  expect(row.original).toEqual(daily.pay);
  expect((await correctedWorkers(db, 1, oldest)).find((w) => w.code === daily.pay.code)!.marks[day]).toEqual({ mark: 'A', ot: 0, was: 'P' });
  await correct(db, 1, oldest, user, daily.itemId!, { kind: 'pay', day: `${oldest}-01`, amount: daily.pay.rate + 1000 }, 'Wrong rate');
  const both = (await loadLocked(db, 1, oldest))!;
  row = both.rows.find((r) => r.itemId === daily.itemId)!;
  expect(row.pay.earned).toBe((daily.pay.rate + 1000) * (daily.pay.payableDays - 1));
  expect(both.corrections).toHaveLength(2);
  await correct(db, 1, oldest, user, daily.itemId!, { kind: 'pay', day: `${oldest}-01`, amount: daily.pay.rate }, 'Undo');
  await correct(db, 1, oldest, user, daily.itemId!, { kind: 'attendance', day, mark: 'P', ot: 0 }, 'Undo');
  expect((await loadLocked(db, 1, oldest))!.rows.find((r) => r.itemId === daily.itemId)!.pay).toEqual(daily.pay);
});
test('a correction that changes nothing, or falls outside the month, is refused', async () => {
  await as(1);
  const user = await adminId(), row = (await loadLocked(db, 1, oldest))!.rows[0];
  await expect(correct(db, 1, oldest, user, row.itemId!, { kind: 'pay', day: `${oldest}-01`, amount: row.pay.rate }, 'x')).rejects.toThrow(/nothing to correct/);
  await expect(correct(db, 1, oldest, user, row.itemId!, { kind: 'pay', day: `${previous}-01`, amount: 100 }, 'x')).rejects.toThrow(/date in this month/);
});
test('every approved worker can be reproduced from the register', async () => {
  for (const id of [1, 2]) {
    await as(id);
    const { rows, settings } = (await loadLocked(db, id, oldest))!;
    const workers = await correctedWorkers(db, id, oldest);
    for (const r of rows) expect(calculate(workers.find((w) => w.code === r.pay.code)!, oldest, settings).pay).toEqual(r.pay);
  }
});
test('a cancelled payment stops counting but stays on record, and cancels once', async () => {
  await as(1);
  const user = await adminId(), before = (await loadLocked(db, 1, oldest))!, p = before.payments[0];
  await cancelEntry(db, 1, user, 'payment', p.id, 'Typed twice');
  const after = (await loadLocked(db, 1, oldest))!;
  expect(after.payments).toHaveLength(before.payments.length);
  expect(after.payments[0].cancelled).toBe('Typed twice');
  expect(after.rows.find((r) => r.pay.name === p.name)!.paid).toBe(0);
  await expect(cancelEntry(db, 1, user, 'payment', p.id, 'again')).rejects.toThrow(/already cancelled/);
});
test('a company cannot cancel or correct another company\'s records', async () => {
  await as(1);
  const mine = (await loadLocked(db, 1, oldest))!, user = await adminId();
  await as(2);
  await expect(cancelEntry(db, 2, user, 'payment', mine.payments[0].id, 'x')).rejects.toThrow(/not found/);
  await expect(correct(db, 2, oldest, user, mine.rows[0].itemId!, { kind: 'pay', day: `${oldest}-01`, amount: 100 }, 'x')).rejects.toThrow(/Choose a worker/);
});
test('a month with blanks cannot be approved', async () => {
  await as(1);
  await db.query('DELETE FROM attendance WHERE day = $1', [`${previous}-12`]);
  const user = (await db.query("SELECT id FROM app_user WHERE role = 'admin'")).rows[0].id;
  await expect(approveMonth(db, 1, previous, user)).rejects.toThrow(/missing/);
});
