import pg from 'pg';
pg.types.setTypeParser(1082, (v) => v); // keep dates as YYYY-MM-DD, free of timezone shifts
export const OWNER_URL = process.env.OWNER_URL ?? 'postgres://owner@127.0.0.1:5433/payroll';
export const APP_URL = process.env.DATABASE_URL ?? 'postgres://payroll_app@127.0.0.1:5433/payroll';
export const PANEL_URL = process.env.PANEL_URL ?? 'postgres://payroll_panel@127.0.0.1:5433/payroll';
/** True only for a database on this computer. */
export function isLocal(url: string) {
  const u = new URL(url);
  return ['127.0.0.1', 'localhost'].includes(u.hostname) && !u.searchParams.has('host');
}
/** Cookies are HTTPS-only whenever the database is online, unless COOKIE_SECURE says otherwise. */
export const SECURE_COOKIES = process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : !isLocal(APP_URL);
export default pg;
