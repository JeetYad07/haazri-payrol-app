import 'server-only';
import type { Pool } from 'pg';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { hashToken } from './auth.ts';
import pg, { onlyAs, PANEL_URL } from './pg.ts';

const store = globalThis as unknown as { panelPool?: Pool };
/** Connects as a database role that cannot read workers, pay or attendance. */
export const panel = (store.panelPool ??= new pg.Pool({ connectionString: onlyAs('payroll_panel', PANEL_URL), max: 3 }));
export const OWNER_COOKIE = 'haazri_owner';
export const requireOwner = cache(async (): Promise<{ id: number; name: string }> => {
  const token = (await cookies()).get(OWNER_COOKIE)?.value;
  const row = token && (await panel.query(
    'SELECT u.id, u.name FROM panel_session s JOIN panel_user u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()', [hashToken(token)])).rows[0];
  return row || redirect('/owner/login');
});
