import 'server-only';
import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { pool } from './db.ts';
import { thisMonth } from './format.ts';
import type { CompanySettings } from './payroll.ts';

export const COOKIE = 'haazri_session';
export type User = {
  id: number; email: string; name: string; must_change: boolean; role: 'admin' | 'auditor';
  access_from: string | null; access_to: string | null; expires_on: string | null;
  company_id: number; company_name: string; place: string; color: string; settings: CompanySettings;
};
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return (await pool.query('SELECT * FROM auth_session($1)', [hashToken(token)])).rows[0] ?? null;
});
export async function requireUser() {
  const user = (await currentUser()) ?? redirect('/login');
  if (user.must_change) redirect('/password');
  return user;
}
export async function requireAdmin() {
  const user = await currentUser();
  if (!user) redirect('/admin/login');
  if (user.must_change) redirect('/password');
  if (user.role !== 'admin') redirect('/payroll');
  return user;
}
export const canSee = (user: User, month: string) => user.role === 'admin'
  || (month >= user.access_from!.slice(0, 7) && month <= user.access_to!.slice(0, 7));
export const validMonth = (v: unknown): v is string => typeof v === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(v);

/** The month in the address bar, or the most useful one this person may open. */
export function pickMonth(user: User, wanted: unknown) {
  if (validMonth(wanted) && canSee(user, wanted)) return wanted;
  return user.role === 'admin' ? thisMonth() : user.access_to!.slice(0, 7);
}
