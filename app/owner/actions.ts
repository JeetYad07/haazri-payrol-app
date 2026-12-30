'use server';
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { hashToken, validMonth } from '@/lib/auth';
import { BRAND } from '@/lib/brand';
import { attempt, email, number, paise, temporaryPassword, text, type Result } from '@/lib/form';
import { monthName, thisMonth } from '@/lib/format';
import { OWNER_COOKIE, panel, requireOwner } from '@/lib/owner';
import { TOO_MANY, verify } from '@/lib/guard';
import { hashPassword } from '@/lib/password';
import { SECURE_COOKIES } from '@/lib/pg';
import { COMPANY_DEFAULTS, UserError } from '@/lib/store';

export async function ownerSignIn(_: Result, form: FormData): Promise<Result> {
  const address = String(form.get('email') ?? '').trim();
  const user = (await panel.query('SELECT id, password_hash FROM panel_user WHERE email = lower($1)', [address])).rows[0];
  const check = await verify(panel, `owner:${address}`, String(form.get('password') ?? ''), user?.password_hash);
  if (check === 'blocked') return { ok: false, message: TOO_MANY };
  if (check === 'wrong') return { ok: false, message: 'Email or password is incorrect.' };
  const token = randomBytes(32).toString('hex');
  await panel.query("INSERT INTO panel_session VALUES ($1, $2, now() + interval '12 hours')", [hashToken(token), user.id]);
  (await cookies()).set(OWNER_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/owner', maxAge: 12 * 3600, secure: SECURE_COOKIES });
  redirect('/owner');
}
export async function ownerSignOut() {
  const jar = await cookies();
  const token = jar.get(OWNER_COOKIE)?.value;
  if (token) await panel.query('DELETE FROM panel_session WHERE token_hash = $1', [hashToken(token)]);
  jar.delete({ name: OWNER_COOKIE, path: '/owner' });
  redirect('/owner/login');
}
export async function changeOwnerPassword(_: Result, form: FormData): Promise<Result> {
  const { id } = await requireOwner();
  const current = String(form.get('current') ?? ''), next = String(form.get('next') ?? '');
  const user = (await panel.query('SELECT email, password_hash FROM panel_user WHERE id = $1', [id])).rows[0];
  const check = await verify(panel, `owner:${user.email}`, current, user.password_hash);
  if (check === 'blocked') return { ok: false, message: TOO_MANY };
  if (check === 'wrong') return { ok: false, message: 'The current password is incorrect.' };
  if (next.length < 10 || next.length > 200) return { ok: false, message: 'Use at least 10 characters.' };
  if (next !== form.get('again')) return { ok: false, message: 'The new passwords do not match.' };
  if (next === current) return { ok: false, message: 'Choose a password different from the current one.' };
  // One statement, so the password never changes without signing the other devices out.
  await panel.query('WITH changed AS (UPDATE panel_user SET password_hash = $2 WHERE id = $1 RETURNING id) DELETE FROM panel_session s USING changed WHERE s.user_id = changed.id AND s.token_hash <> $3',
    [id, hashPassword(next), hashToken((await cookies()).get(OWNER_COOKIE)!.value)]);
  return { ok: true, message: 'Password changed. Other devices are signed out.' };
}

export async function addCompany(_: Result, form: FormData): Promise<Result> {
  await requireOwner();
  return attempt(async () => {
    const company = [text(form, 'company', 'the company name'), text(form, 'place', 'the address'), BRAND, COMPANY_DEFAULTS];
    const admin = text(form, 'name', "the admin's name"), address = email(form), password = temporaryPassword();
    const db = await panel.connect();
    try {
      await db.query('BEGIN');
      const id = (await db.query('INSERT INTO company (name, place, color, settings) VALUES ($1,$2,$3,$4) RETURNING id', company)).rows[0].id;
      await db.query("INSERT INTO app_user (company_id, email, name, role, password_hash, must_change) VALUES ($1,$2,$3,'admin',$4,true)", [id, address, admin, hashPassword(password)]);
      await db.query('COMMIT');
    } catch (e) { await db.query('ROLLBACK'); throw e; } finally { db.release(); }
    return `${company[0]} added. ${address} signs in with temporary password ${password} (shown only once).`;
  });
}
export async function setActive(id: number, active: boolean, _: Result, __: FormData): Promise<Result> {
  await requireOwner();
  return attempt(async () => {
    await panel.query('UPDATE company SET active = $2 WHERE id = $1', [id, active]);
    return active ? 'Company resumed.' : 'Company paused. Its users are signed out.';
  });
}
export async function resetPassword(id: number, _: Result, __: FormData): Promise<Result> {
  await requireOwner();
  return attempt(async () => {
    const password = temporaryPassword();
    const done = await panel.query('UPDATE app_user SET password_hash = $2, must_change = true WHERE id = $1', [id, hashPassword(password)]);
    if (!done.rowCount) throw new UserError('That user no longer exists.');
    await panel.query('DELETE FROM session WHERE user_id = $1', [id]);
    return `Temporary password: ${password} (shown only once).`;
  });
}

export async function saveRates(_: Result, form: FormData): Promise<Result> {
  await requireOwner();
  return attempt(async () => {
    const month = form.get('month');
    if (!validMonth(month)) throw new UserError('Enter the starting month as YYYY-MM.');
    const bps = (name: string, label: string) => Math.round(number(form, name, label, 0, 100) * 100);
    await panel.query(`INSERT INTO statutory_rate VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (effective_from) DO UPDATE SET pf_bps = excluded.pf_bps,
      pf_ceiling = excluded.pf_ceiling, esi_employee_bps = excluded.esi_employee_bps, esi_employer_bps = excluded.esi_employer_bps, esi_ceiling = excluded.esi_ceiling`,
      [`${month}-01`, bps('pf', 'PF rate'), paise(form, 'pfCeiling', 'PF ceiling'), bps('esiEmployee', 'Worker ESI rate'), bps('esiEmployer', 'Employer ESI rate'), paise(form, 'esiCeiling', 'ESI ceiling')]);
    return `Rates saved from ${monthName(month)}. Months already approved keep the rates they used.`;
  });
}
export async function removeRates(from: string, _: Result, __: FormData): Promise<Result> {
  await requireOwner();
  return attempt(async () => {
    const done = await panel.query('DELETE FROM statutory_rate WHERE effective_from = $1 AND effective_from > $2', [from, `${thisMonth()}-01`]);
    if (!done.rowCount) throw new UserError('Only rates that have not started yet can be removed.');
    return 'Rates removed.';
  });
}
