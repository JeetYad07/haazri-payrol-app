import pg from 'pg';
pg.types.setTypeParser(1082, (v) => v); // keep dates as YYYY-MM-DD, free of timezone shifts
// verify-full: always check the server's certificate, now and in future driver versions.
export const OWNER_URL = (process.env.OWNER_URL ?? 'postgres://owner@127.0.0.1:5433/payroll').replace('sslmode=require', 'sslmode=verify-full');
// Neon's tools set DATABASE_URL to the database owner, who bypasses company separation. The app never reads that name.
export const APP_URL = process.env.APP_DATABASE_URL ?? 'postgres://payroll_app@127.0.0.1:5433/payroll';
export const PANEL_URL = process.env.PANEL_DATABASE_URL ?? 'postgres://payroll_panel@127.0.0.1:5433/payroll';
/** True only for a database on this computer. */
export function isLocal(url: string) {
  const u = new URL(url);
  return ['127.0.0.1', 'localhost'].includes(u.hostname) && !u.searchParams.has('host');
}
/** Stops the app if it was given a more powerful login than it should have. */
export function onlyAs(role: string, url: string) {
  if (new URL(url).username !== role) throw new Error(`This connection must sign in as ${role}. Check the database settings.`);
  return url;
}
/** Cookies are HTTPS-only whenever the database is online, unless COOKIE_SECURE says otherwise. */
export const SECURE_COOKIES = process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : !isLocal(APP_URL);
export default pg;
