'use server';
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, hashToken, currentUser, requireAdmin, validMonth } from '@/lib/auth';
import { cancelEntry, correct, type Change as Fix } from '@/lib/corrections';
import { forCompany, pool } from '@/lib/db';
import { rupees, today } from '@/lib/format';
import { attempt, color as readColor, date, email as readEmail, isDay, number, paise, pastDate, temporaryPassword, text, type Result } from '@/lib/form';
import { TOO_MANY, verify } from '@/lib/guard';
import { hashPassword } from '@/lib/password';
import { SECURE_COOKIES } from '@/lib/pg';
import { MARKS, type CompanySettings, type Mark } from '@/lib/payroll';
import { approveMonth, holdCompany, loadLocked, UserError } from '@/lib/store';

export type { Result };

export async function signIn(role: 'admin' | 'auditor', _: Result, form: FormData): Promise<Result> {
  const email = String(form.get('email') ?? '').trim();
  const user = (await pool.query('SELECT * FROM auth_find($1)', [email])).rows[0];
  const check = await verify(pool, email, String(form.get('password') ?? ''), user?.password_hash);
  if (check === 'blocked') return { ok: false, message: TOO_MANY };
  if (check === 'wrong') return { ok: false, message: 'Email or password is incorrect.' };
  if (user.role !== role) {
    return { ok: false, message: `This account signs in on the ${user.role === 'admin' ? 'admin' : 'auditor'} page.` };
  }
  if (!user.active) return { ok: false, message: 'This company account is paused. Contact Haazri support.' };
  const token = randomBytes(32).toString('hex');
  await pool.query('SELECT auth_open($1, $2)', [user.id, hashToken(token)]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 12 * 3600, secure: SECURE_COOKIES,
  });
  redirect(role === 'admin' ? '/attendance' : '/payroll');
}
export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await pool.query('SELECT auth_close($1)', [hashToken(token)]);
  jar.delete(COOKIE);
  redirect('/login');
}

export type Change = { employee: number; day: string; mark: string | null; ot: number };
export async function saveAttendance(month: string, changes: Change[]): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    if (!validMonth(month) || !Array.isArray(changes) || changes.length > 20000) throw new UserError('Nothing to save.');
    await forCompany(user, async (db) => {
      await holdCompany(db, user.company_id);
      const workers = new Map((await db.query('SELECT id, joined_on, left_on FROM employee WHERE company_id = $1', [user.company_id])).rows.map((w) => [w.id, w]));
      for (const c of changes) {
        const w = workers.get(c.employee);
        if (!w || !isDay(c.day) || !c.day.startsWith(month) || c.day > today() || c.day < w.joined_on || (w.left_on && c.day > w.left_on)) {
          throw new UserError('Attendance can only be marked for working dates up to today.');
        }
        if (c.mark === null) {
          await db.query('DELETE FROM attendance WHERE company_id = $1 AND employee_id = $2 AND day = $3', [user.company_id, c.employee, c.day]);
          continue;
        }
        if (!Object.hasOwn(MARKS, c.mark) || !Number.isInteger(c.ot) || c.ot < 0 || c.ot > 720) throw new UserError('Overtime must be between 0 and 12 hours.');
        await db.query(`INSERT INTO attendance VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (employee_id, day) DO UPDATE SET mark = excluded.mark, ot_minutes = excluded.ot_minutes`,
          [user.company_id, c.employee, c.day, c.mark, c.ot]);
      }
    });
    return 'Attendance saved.';
  });
}

export async function approve(month: string, _: Result, __: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    if (!validMonth(month)) throw new UserError('Pick a month.');
    await forCompany(user, (db) => approveMonth(db, user.company_id, month, user.id));
    return 'Payroll approved and locked.';
  });
}

const addPayment = 'INSERT INTO payment (company_id, item_id, amount, method, reference, paid_on) VALUES ($1,$2,$3,$4,$5,$6)';
const recorded = (n: number) => `${n} payment${n === 1 ? '' : 's'} recorded.`;

/** One transfer or cash voucher that covers everyone's remaining pay. */
export async function payEveryone(month: string, _: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const method = text(form, 'method', 'a payment method'), reference = text(form, 'reference', 'a payment reference');
    const paidOn = pastDate(form, 'paid_on', 'the payment date');
    return recorded(await forCompany(user, async (db) => {
      await holdCompany(db, user.company_id);
      const data = await loadLocked(db, user.company_id, month);
      if (!data) throw new UserError('Approve the payroll before recording payments.');
      const rows = data.rows.filter((r) => r.pay.net > r.paid);
      if (!rows.length) throw new UserError('Everyone is already paid for this month.');
      for (const r of rows) await db.query(addPayment, [user.company_id, r.itemId, r.pay.net - r.paid, method, reference, paidOn]);
      return rows.length;
    }));
  });
}

/** Separate payments. Only workers with a reference filled in are recorded. */
export async function payEach(month: string, _: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const method = text(form, 'method', 'a payment method'), paidOn = pastDate(form, 'paid_on', 'the payment date');
    return recorded(await forCompany(user, async (db) => {
      await holdCompany(db, user.company_id);
      const data = await loadLocked(db, user.company_id, month);
      if (!data) throw new UserError('Approve the payroll before recording payments.');
      const rows = data.rows.filter((r) => String(form.get(`reference-${r.itemId}`) ?? '').trim());
      if (!rows.length) throw new UserError('Enter the reference for at least one worker.');
      const used = new Map<string, string>();
      for (const r of rows) {
        const reference = text(form, `reference-${r.itemId}`, `a shorter reference for ${r.pay.name}`);
        const other = used.get(reference.toLowerCase());
        if (other) throw new UserError(`${other} and ${r.pay.name} have the same reference. Check them, or use one transfer for everyone.`);
        used.set(reference.toLowerCase(), r.pay.name);
        await db.query(addPayment, [user.company_id, r.itemId, paise(form, `amount-${r.itemId}`, `Amount for ${r.pay.name}`), method, reference, paidOn]);
      }
      return rows.length;
    }));
  });
}

export async function recordDeposit(month: string, _: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const kind = text(form, 'kind', 'PF or ESI');
    const value = paise(form, 'amount', 'Amount');
    const reference = text(form, 'reference', 'the challan number');
    const paidOn = pastDate(form, 'paid_on', 'the deposit date');
    await forCompany(user, async (db) => {
      const data = await loadLocked(db, user.company_id, month);
      if (!data) throw new UserError('Approve the payroll before recording deposits.');
      await db.query('INSERT INTO deposit (company_id, run_id, kind, amount, reference, paid_on) VALUES ($1,$2,$3,$4,$5,$6)',
        [user.company_id, data.run!.id, kind, value, reference, paidOn]);
    });
    return `${kind} deposit recorded.`;
  });
}

export async function addWorker(_: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const name = text(form, 'name', 'a name');
    const joined = date(form, 'joined_on', 'the joining date');
    const values = [user.company_id, text(form, 'code', 'a worker code'), name, text(form, 'trade', 'the type of work'),
      text(form, 'pay_type', 'daily or monthly'), String(form.get('phone') ?? '').slice(0, 20), joined];
    const rate = paise(form, 'rate', 'Pay');
    await forCompany(user, async (db) => {
      await holdCompany(db, user.company_id);
      const id = (await db.query('INSERT INTO employee (company_id, code, name, trade, pay_type, phone, joined_on) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', values)).rows[0].id;
      await db.query('INSERT INTO salary_rate VALUES ($1,$2,$3,$4)', [user.company_id, id, joined, rate]);
    });
    return `${name} added.`;
  });
}

export async function changeRate(_: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const id = number(form, 'employee', 'Worker', 1, 2147483647);
    const from = date(form, 'effective_from', 'the start date');
    const rate = paise(form, 'rate', 'Pay');
    await forCompany(user, async (db) => {
      await holdCompany(db, user.company_id);
      const w = (await db.query('SELECT joined_on FROM employee WHERE company_id = $1 AND id = $2', [user.company_id, id])).rows[0];
      if (!w) throw new UserError('Choose a worker.');
      if (from < w.joined_on) throw new UserError('The new pay cannot start before the joining date.');
      await db.query(`INSERT INTO salary_rate VALUES ($1,$2,$3,$4)
        ON CONFLICT (employee_id, effective_from) DO UPDATE SET amount = excluded.amount`, [user.company_id, id, from, rate]);
    });
    return 'New pay saved.';
  });
}

export async function saveSettings(_: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const color = readColor(form);
    const settings: CompanySettings = {
      shiftHours: number(form, 'shiftHours', 'Shift hours', 1, 24),
      weeklyOff: number(form, 'weeklyOff', 'Weekly off', 0, 6),
      otMultiplier: number(form, 'otMultiplier', 'Overtime rate', 1, 5),
    };
    const name = text(form, 'name', 'the company name'), place = text(form, 'place', 'the address');
    await forCompany(user, async (db) => {
      await holdCompany(db, user.company_id);
      await db.query('UPDATE company SET name = $2, place = $3, color = $4, settings = $5 WHERE id = $1', [user.company_id, name, place, color, settings]);
    });
    return 'Settings saved. Approved months keep their old rules.';
  });
}

export async function saveAuditor(_: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const id = number(form, 'id', 'Auditor', 1, 2147483647);
    const from = date(form, 'from', 'the first month'), to = date(form, 'to', 'the last month'), expires = date(form, 'expires_on', 'the expiry date');
    if (to < from) throw new UserError('The last day must be after the first day.');
    await forCompany(user, (db) => db.query(
      `UPDATE app_user SET access_from = $3, access_to = $4, expires_on = $5 WHERE company_id = $1 AND id = $2 AND role = 'auditor'`,
      [user.company_id, id, from, to, expires]));
    return 'Auditor access saved.';
  });
}

export async function addAuditor(_: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const name = text(form, 'name', 'a name'), address = readEmail(form), password = temporaryPassword();
    const from = date(form, 'from', 'the first month'), to = date(form, 'to', 'the last month'), expires = date(form, 'expires_on', 'the expiry date');
    if (to < from) throw new UserError('The last day must be after the first day.');
    await forCompany(user, (db) => db.query(
      `INSERT INTO app_user (company_id, email, name, role, password_hash, must_change, access_from, access_to, expires_on) VALUES ($1,$2,$3,'auditor',$4,true,$5,$6,$7)`,
      [user.company_id, address, name, hashPassword(password), from, to, expires]));
    return `${address} signs in with temporary password ${password} (shown only once).`;
  });
}

export async function changePassword(_: Result, form: FormData): Promise<Result> {
  const user = await currentUser();
  if (!user) redirect('/login');
  const current = String(form.get('current') ?? ''), next = String(form.get('next') ?? '');
  const stored = (await pool.query('SELECT password_hash FROM auth_find($1)', [user.email])).rows[0];
  const check = await verify(pool, user.email, current, stored.password_hash);
  if (check === 'blocked') return { ok: false, message: TOO_MANY };
  if (check === 'wrong') return { ok: false, message: 'The current password is incorrect.' };
  if (next.length < 10 || next.length > 200) return { ok: false, message: 'Use at least 10 characters.' };
  if (next !== form.get('again')) return { ok: false, message: 'The new passwords do not match.' };
  if (next === current) return { ok: false, message: 'Choose a password different from the current one.' };
  await pool.query('SELECT auth_set_password($1, $2, $3)', [user.id, hashPassword(next), hashToken((await cookies()).get(COOKIE)!.value)]);
  redirect('/');
}

export async function correctPay(month: string, kind: Fix['kind'], _: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    if (!validMonth(month)) throw new UserError('Pick a month.');
    const item = number(form, 'item', 'Worker', 1, 2147483647);
    const day = date(form, 'day', 'a date'), reason = text(form, 'reason', 'the reason');
    let change: Fix;
    if (kind === 'pay') change = { kind, day, amount: paise(form, 'amount', 'Pay') };
    else {
      const mark = text(form, 'mark', 'the correct attendance');
      if (!Object.hasOwn(MARKS, mark)) throw new UserError('Choose the correct attendance.');
      const ot = mark === 'A' || mark === 'L' ? 0 : Math.round(number(form, 'ot', 'Overtime hours', 0, 12) * 60);
      change = { kind: 'attendance', day, mark: mark as Mark, ot };
    }
    const { before, after } = await forCompany(user, (db) => correct(db, user.company_id, month, user.id, item, change, reason));
    return `${after.name}'s net pay is now ${rupees(after.net)} (was ${rupees(before.net)}).`;
  });
}

export async function cancel(kind: 'payment' | 'deposit', id: number, _: Result, form: FormData): Promise<Result> {
  const user = await requireAdmin();
  return attempt(async () => {
    const reason = text(form, 'reason', 'the reason');
    await forCompany(user, (db) => cancelEntry(db, user.company_id, user.id, kind, id, reason));
    return 'Entry cancelled.';
  });
}
