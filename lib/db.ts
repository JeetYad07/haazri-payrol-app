import 'server-only';
import type { ClientBase, Pool } from 'pg';
import pg, { APP_URL, onlyAs } from './pg.ts';

const store = globalThis as unknown as { payrollPool?: Pool };
export const pool = (store.payrollPool ??= new pg.Pool({ connectionString: onlyAs('payroll_app', APP_URL), max: 10 }));

/** Every company query runs here. Auditors get a read-only transaction, so no code path can write for them. */
export async function forCompany<T>(user: { company_id: number; role: string }, fn: (db: ClientBase) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query(user.role === 'admin' ? 'BEGIN' : 'BEGIN READ ONLY');
    await db.query("SELECT set_config('app.company_id', $1, true)", [String(user.company_id)]);
    const result = await fn(db);
    await db.query('COMMIT');
    return result;
  } catch (e) {
    await db.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}
