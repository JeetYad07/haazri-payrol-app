import type { ReactNode } from 'react';
import type { Result } from '@/app/actions';
import { ActionForm } from './action-form';
/** Account details beside the change-password form, shared by company users and the owner. */
export function Profile({ name, email, role, facts, note, action, back }: {
  name: string; email?: string; role: string; facts: [string, string][]; note: ReactNode; back?: [string, string];
  action: (previous: Result, form: FormData) => Promise<Result>;
}) {
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return <main className="page profile"><div className="title"><h1>Profile and security</h1>{back && <a className="button" href={back[0]}>{back[1]}</a>}</div>
    <section className="card who"><span className="avatar" aria-hidden="true">{initials}</span><div><h2>{name}</h2>{email && <p>{email}</p>}</div><span className="tag m-P">{role}</span>
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
    <section className="card"><h2>Change password</h2><p>{note}</p>
      <ActionForm action={action} button="Save password">
        <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>
        <label>New password, at least 10 characters<input name="next" type="password" autoComplete="new-password" minLength={10} maxLength={200} required /></label>
        <label>New password again<input name="again" type="password" autoComplete="new-password" minLength={10} maxLength={200} required /></label>
      </ActionForm></section></main>;
}
