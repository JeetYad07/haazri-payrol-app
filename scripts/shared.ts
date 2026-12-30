import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Client } from 'pg';
import { isLocal, OWNER_URL } from '../lib/pg.ts';
export const local = isLocal(OWNER_URL);
/** Easy passwords exist only on this computer. Anywhere else they are random. */
export const starter = (demo: string) => (local ? demo : randomBytes(15).toString('base64url'));
export const UPGRADES = ['owner', 'statutory', 'corrections', 'security'];
export async function runSql(db: Client, names: string[]) {
  for (const n of names) await db.query(readFileSync(new URL(`../db/${n}.sql`, import.meta.url), 'utf8'));
}
