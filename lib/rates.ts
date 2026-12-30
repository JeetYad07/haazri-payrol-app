import type { ClientBase, Pool } from 'pg';
import { thisMonth } from './format.ts';
import type { Statutory } from './payroll.ts';
import { STATUTORY_COLUMNS } from './store.ts';
export type Rate = Statutory & { from: string };
/** Newest first. */
export const loadRates = async (db: ClientBase | Pool): Promise<Rate[]> =>
  (await db.query(`SELECT effective_from AS "from", ${STATUTORY_COLUMNS} FROM statutory_rate ORDER BY effective_from DESC`)).rows;
/** The rates in force now, then any that are already scheduled. */
export function currentAndNext(rates: Rate[]) {
  const i = rates.findIndex((r) => r.from.slice(0, 7) <= thisMonth());
  return rates.slice(0, i + 1).reverse();
}
