import type { CSSProperties } from 'react';
import { redirect } from 'next/navigation';
import { changePassword } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { currentUser } from '@/lib/auth';
export default async function Page() {
  const user = await currentUser();
  if (!user) redirect('/login');
  return <main className="page narrow" style={{ '--cloth': user.color } as CSSProperties}><h1>Change password</h1>
    <p>{user.must_change ? 'You signed in with a temporary password. Choose your own to continue.' : `For ${user.email}. Other devices will be signed out.`}</p>
    <ActionForm action={changePassword} button="Save password">
      <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>
      <label>New password, at least 10 characters<input name="next" type="password" autoComplete="new-password" minLength={10} maxLength={200} required /></label>
    </ActionForm>
    {!user.must_change && <p><a href="/">Back without changing</a></p>}</main>;
}
