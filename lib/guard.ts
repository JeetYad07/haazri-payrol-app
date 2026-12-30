import 'server-only';
import { headers } from 'next/headers';
import type { Pool } from 'pg';
import { checkPassword, hashPassword } from './password.ts';

const nobody = hashPassword('no such account');
export const TOO_MANY = 'Too many attempts. Wait 15 minutes, then try again.';
/** Checks a password with guessing limits. Unknown accounts take the same time as real ones. */
export async function verify(db: Pool, account: string, password: string, stored: string | undefined): Promise<'ok' | 'wrong' | 'blocked'> {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (!(await db.query('SELECT auth_attempt($1, $2) AS allowed', [account, ip])).rows[0].allowed) return 'blocked';
  const match = checkPassword(password.slice(0, 500), stored ?? nobody);
  if (!match || !stored) return 'wrong';
  await db.query('SELECT auth_clear($1, $2)', [account, ip]);
  return 'ok';
}
