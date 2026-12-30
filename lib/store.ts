// Payroll reads and writes shared by the app, the seed and the tests.
import type { ClientBase } from 'pg';
import type { Change } from './corrections.ts';
import { calculate, daysOf, type CompanySettings, type Mark, type Pay, type Settings, type Worker } from './payroll.ts';

export const COMPANY_DEFAULTS: CompanySettings = { shiftHours: 8, weeklyOff: 0, otMultiplier: 2 };

export const STATUTORY_COLUMNS = `pf_bps AS "pfBps", pf_ceiling AS "pfCeiling", esi_employee_bps AS "esiEmployeeBps",
  esi_employer_bps AS "esiEmployerBps", esi_ceiling AS "esiCeiling"`;

/** The company's own rules plus the PF and ESI rates in force that month. */
export async function loadSettings(db: ClientBase, companyId: number, month: string): Promise<Settings> {
  const own = (await db.query('SELECT settings FROM company WHERE id = $1', [companyId])).rows[0].settings;
  const law = (await db.query(`SELECT ${STATUTORY_COLUMNS} FROM statutory_rate WHERE effective_from <= $1 ORDER BY effective_from DESC LIMIT 1`, [`${month}-01`])).rows[0];
  if (!law) throw new UserError('No PF and ESI rates are set for this month.');
  return { ...own, ...law };
}

export async function loadWorkers(db: ClientBase, companyId: number, month: string): Promise<Worker[]> {
  const days = daysOf(month);
  const range = [companyId, days[0], days.at(-1)];
  const { rows } = await db.query(
    `SELECT id, code, name, trade, pay_type, joined_on, left_on FROM employee
     WHERE company_id = $1 AND joined_on <= $3 AND (left_on IS NULL OR left_on >= $2) ORDER BY code`, range);
  const rates = (await db.query('SELECT employee_id, effective_from, amount FROM salary_rate WHERE company_id = $1', [companyId])).rows;
  const marks = (await db.query('SELECT employee_id, day, mark, ot_minutes FROM attendance WHERE company_id = $1 AND day BETWEEN $2 AND $3', range)).rows;
  const byId = new Map<number, Worker>(rows.map((r) => [r.id, { ...r, rates: [], marks: {} }]));
  for (const r of rates) byId.get(r.employee_id)?.rates.push({ from: r.effective_from, amount: r.amount });
  for (const m of marks) {
    const w = byId.get(m.employee_id);
    if (w) w.marks[m.day] = { mark: m.mark as Mark, ot: m.ot_minutes };
  }
  return [...byId.values()];
}

export type Row = { itemId: number | null; pay: Pay; original: Pay; paid: number; missing: number };
type Cancelled = { cancelled: string | null; cancelledBy: string | null; cancelledAt: Date | null };
export type Deposit = Cancelled & { id: number; kind: 'PF' | 'ESI'; amount: number; reference: string; paid_on: string };
export type Payment = Cancelled & { id: number; name: string; amount: number; method: string; reference: string; paid_on: string };
export type Correction = { id: number; change: Change; before: Pay; after: Pay; reason: string; by: string; at: Date };
export type Month = {
  run: { id: number; approvedAt: Date; approvedBy: string } | null;
  settings: Settings; rows: Row[]; deposits: Deposit[]; payments: Payment[]; corrections: Correction[];
};

export async function loadLocked(db: ClientBase, companyId: number, month: string): Promise<Month | null> {
  const run = (await db.query(
    `SELECT r.id, r.settings, r.approved_at, u.name FROM payroll_run r JOIN app_user u ON u.id = r.approved_by
     WHERE r.company_id = $1 AND r.month = $2`, [companyId, `${month}-01`])).rows[0];
  if (!run) return null;
  const query = async (sql: string) => (await db.query(sql, [companyId, run.id])).rows;
  const items = await query(
    `SELECT i.id, i.detail, (SELECT after FROM correction c WHERE c.item_id = i.id ORDER BY c.id DESC LIMIT 1) AS corrected,
       COALESCE((SELECT sum(amount) FROM payment p WHERE p.item_id = i.id AND NOT EXISTS (SELECT FROM cancellation x WHERE x.payment_id = p.id)), 0) AS paid
     FROM payroll_item i WHERE i.company_id = $1 AND i.run_id = $2 ORDER BY i.detail->>'code'`);
  const cancelled = 'x.reason AS cancelled, u.name AS "cancelledBy", x.created_at AS "cancelledAt"';
  const deposits = await query(
    `SELECT d.id, d.kind, d.amount, d.reference, d.paid_on, ${cancelled} FROM deposit d
     LEFT JOIN cancellation x ON x.deposit_id = d.id LEFT JOIN app_user u ON u.id = x.created_by
     WHERE d.company_id = $1 AND d.run_id = $2 ORDER BY d.id`);
  const payments = await query(
    `SELECT p.id, i.detail->>'name' AS name, p.amount, p.method, p.reference, p.paid_on, ${cancelled} FROM payment p
     JOIN payroll_item i ON i.id = p.item_id LEFT JOIN cancellation x ON x.payment_id = p.id LEFT JOIN app_user u ON u.id = x.created_by
     WHERE p.company_id = $1 AND i.run_id = $2 ORDER BY p.id`);
  const corrections = await query(
    `SELECT c.id, c.change, c.before, c.after, c.reason, u.name AS by, c.created_at AS at FROM correction c
     JOIN payroll_item i ON i.id = c.item_id JOIN app_user u ON u.id = c.created_by
     WHERE c.company_id = $1 AND i.run_id = $2 ORDER BY c.id`);
  return {
    run: { id: run.id, approvedAt: run.approved_at, approvedBy: run.name }, settings: run.settings,
    rows: items.map((i) => ({ itemId: i.id, pay: i.corrected ?? i.detail, original: i.detail, paid: Number(i.paid), missing: 0 })),
    deposits, payments, corrections,
  };
}

export async function loadDraft(db: ClientBase, companyId: number, month: string): Promise<Month> {
  const settings = await loadSettings(db, companyId, month);
  const rows = (await loadWorkers(db, companyId, month)).map((w) => {
    const { pay, missing } = calculate(w, month, settings);
    return { itemId: null, pay, original: pay, paid: 0, missing: missing.length };
  });
  return { run: null, settings, rows, deposits: [], payments: [], corrections: [] };
}

export class UserError extends Error {}

/** Attendance saves and approval take the same lock, so a mark cannot slip in during approval. */
export const holdCompany = (db: ClientBase, companyId: number) =>
  db.query('SELECT pg_advisory_xact_lock(4711, $1)', [companyId]);

export async function approveMonth(db: ClientBase, companyId: number, month: string, userId: number) {
  await holdCompany(db, companyId);
  if (await loadLocked(db, companyId, month)) throw new UserError('This month is already approved.');
  const workers = await loadWorkers(db, companyId, month);
  if (!workers.length) throw new UserError('There are no workers in this month.');
  const settings = await loadSettings(db, companyId, month);
  const results = workers.map((w) => ({ w, ...calculate(w, month, settings) }));
  const gaps = results.reduce((n, r) => n + r.missing.length, 0);
  if (gaps) throw new UserError(`${gaps} attendance entries are missing. Fill them in, then approve.`);
  const run = (await db.query(
    'INSERT INTO payroll_run (company_id, month, settings, approved_by) VALUES ($1, $2, $3, $4) RETURNING id',
    [companyId, `${month}-01`, settings, userId])).rows[0].id as number;
  for (const r of results) {
    await db.query('INSERT INTO payroll_item (company_id, run_id, employee_id, detail, net) VALUES ($1, $2, $3, $4, $5)',
      [companyId, run, r.w.id, r.pay, r.pay.net]);
  }
  return run;
}
