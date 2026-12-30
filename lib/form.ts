import 'server-only';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { today } from './format.ts';
import { UserError } from './store.ts';

export type Result = { ok: boolean; message: string } | null;
export async function attempt(work: () => Promise<string>): Promise<Result> {
  try {
    const message = await work();
    revalidatePath('/', 'layout');
    return { ok: true, message };
  } catch (e) {
    const err = e as { code?: string; message: string; constraint?: string };
    if (e instanceof UserError || err.code === 'P0001') return { ok: false, message: err.message };
    if (err.code === '23505') return { ok: false, message: err.constraint === 'app_user_email_key' ? 'That email already has an account.' : 'That already exists. Use a different code or date.' };
    console.error(e);
    return { ok: false, message: 'That could not be saved. Check the values and try again.' };
  }
}
export const text = (f: FormData, name: string, label: string) => {
  const v = String(f.get(name) ?? '').trim();
  if (!v || v.length > 120) throw new UserError(`Enter ${label}.`);
  return v;
};
export const email = (f: FormData) => {
  const v = text(f, 'email', 'an email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new UserError('Enter a valid email.');
  return v;
};
export const color = (f: FormData) => {
  const v = text(f, 'color', 'a colour');
  if (!/^#[0-9a-f]{6}$/.test(v)) throw new UserError('Choose a colour.');
  return v;
};
export const number = (f: FormData, name: string, label: string, min: number, max: number) => {
  const raw = String(f.get(name) ?? '').trim();
  const v = Number(raw);
  if (!raw || !Number.isFinite(v) || v < min || v > max) throw new UserError(`${label} must be between ${min} and ${max}.`);
  return v;
};
export const paise = (f: FormData, name: string, label: string) => Math.round(number(f, name, label, 1, 10_000_000) * 100);
export const isDay = (v: string) => /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
export const date = (f: FormData, name: string, label: string) => {
  const v = String(f.get(name) ?? '');
  if (!isDay(v)) throw new UserError(`Enter ${label}.`);
  return v;
};
export const pastDate = (f: FormData, name: string, label: string) => {
  const v = date(f, name, label);
  if (v > today()) throw new UserError(`${label[0].toUpperCase()}${label.slice(1)} cannot be in the future.`);
  return v;
};
export const temporaryPassword = () => randomBytes(9).toString('base64url');
