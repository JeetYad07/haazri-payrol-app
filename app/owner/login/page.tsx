import type { CSSProperties } from 'react';
import { ownerSignIn } from '@/app/owner/actions';
import { ActionForm } from '@/components/action-form';
export default function Page() {
  return <main className="page narrow" style={{ '--cloth': '#17233f' } as CSSProperties}><h1>Owner sign in</h1><p>For the people who run Haazri, not for client companies.</p>
    <ActionForm action={ownerSignIn} button="Sign in">
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
    </ActionForm></main>;
}
