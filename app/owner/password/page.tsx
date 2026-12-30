import type { CSSProperties } from 'react';
import { changeOwnerPassword } from '@/app/owner/actions';
import { ActionForm } from '@/components/action-form';
import { requireOwner } from '@/lib/owner';
export default async function Page() {
  const owner = await requireOwner();
  return <main className="page narrow" style={{ '--cloth': '#17233f' } as CSSProperties}><h1>Change password</h1>
    <p>For {owner.name}, owner panel. Other devices will be signed out.</p>
    <ActionForm action={changeOwnerPassword} button="Save password">
      <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>
      <label>New password, at least 10 characters<input name="next" type="password" autoComplete="new-password" minLength={10} maxLength={200} required /></label>
      <label>New password again<input name="again" type="password" autoComplete="new-password" minLength={10} maxLength={200} required /></label>
    </ActionForm>
    <p><a href="/owner">Back to companies</a></p></main>;
}
