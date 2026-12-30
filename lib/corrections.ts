import type { ClientBase } from 'pg';
import { calculate, employedOn, type Mark, type Worker } from './payroll.ts';
import { holdCompany, loadLocked, loadWorkers, UserError } from './store.ts';

export type Change = { kind: 'attendance'; day: string; mark: Mark; ot: number } | { kind: 'pay'; day: string; amount: number };

function apply(w: Worker, c: Change) {
  if (c.kind === 'pay') w.rates = [...w.rates.filter((r) => r.from !== c.day), { from: c.day, amount: c.amount }];
  else w.marks[c.day] = { mark: c.mark, ot: c.ot, was: w.marks[c.day]?.was ?? w.marks[c.day]?.mark };
}

/** The register with every correction applied. Corrected marks remember the original in `was`. */
export async function correctedWorkers(db: ClientBase, companyId: number, month: string) {
  const workers = await loadWorkers(db, companyId, month);
  const { rows } = await db.query(
    `SELECT i.employee_id, c.change FROM correction c JOIN payroll_item i ON i.id = c.item_id JOIN payroll_run r ON r.id = i.run_id
     WHERE c.company_id = $1 AND r.month = $2 ORDER BY c.id`, [companyId, `${month}-01`]);
  for (const r of rows) { const w = workers.find((x) => x.id === r.employee_id); if (w) apply(w, r.change); }
  return workers;
}

export async function correct(db: ClientBase, companyId: number, month: string, userId: number, itemId: number, change: Change, reason: string) {
  await holdCompany(db, companyId);
  const locked = await loadLocked(db, companyId, month);
  const row = locked?.rows.find((r) => r.itemId === itemId);
  if (!locked || !row) throw new UserError('Choose a worker from an approved month.');
  const id = (await db.query('SELECT employee_id FROM payroll_item WHERE company_id = $1 AND id = $2', [companyId, itemId])).rows[0].employee_id;
  const worker = (await correctedWorkers(db, companyId, month)).find((w) => w.id === id);
  if (!worker || !change.day.startsWith(month) || !employedOn(worker, change.day)) throw new UserError('Pick a date in this month when the worker was employed.');
  // The stored figures must be reproducible before we build on them.
  const now = calculate(worker, month, locked.settings).pay;
  if (now.gross !== row.pay.gross || now.net !== row.pay.net) throw new UserError('The approved figures could not be reproduced, so nothing was changed. Contact support.');
  apply(worker, change);
  const after = { ...calculate(worker, month, locked.settings).pay, code: row.pay.code, name: row.pay.name, trade: row.pay.trade };
  if (after.gross === row.pay.gross && after.payableDays === row.pay.payableDays && after.otMinutes === row.pay.otMinutes) throw new UserError('That matches the current record, so there is nothing to correct.');
  await db.query('INSERT INTO correction (company_id, item_id, change, before, after, reason, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [companyId, itemId, change, row.pay, after, reason, userId]);
  return { before: row.pay, after };
}

export async function cancelEntry(db: ClientBase, companyId: number, userId: number, kind: 'payment' | 'deposit', id: number, reason: string) {
  await holdCompany(db, companyId);
  const table = kind === 'payment' ? 'payment' : 'deposit';
  const found = (await db.query(`SELECT c.id AS cancelled FROM ${table} x LEFT JOIN cancellation c ON c.${table}_id = x.id WHERE x.company_id = $1 AND x.id = $2`, [companyId, id])).rows[0];
  if (!found) throw new UserError('That entry was not found.');
  if (found.cancelled) throw new UserError('That entry is already cancelled.');
  await db.query(`INSERT INTO cancellation (company_id, ${table}_id, reason, created_by) VALUES ($1,$2,$3,$4)`, [companyId, id, reason, userId]);
}
