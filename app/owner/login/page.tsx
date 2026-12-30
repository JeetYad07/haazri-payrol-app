import { ownerSignIn } from '@/app/owner/actions';
import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/icon';
import { PasswordField } from '@/components/password-field';
export default function Page() {
  return <main className="signin">
    <div className="brand"><span className="logo"><Icon name="building" /></span><h1>Owner sign in</h1><p>For the people who run Haazri, not for client companies</p></div>
    <section className="card"><ActionForm action={ownerSignIn} button="Sign in">
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <PasswordField />
    </ActionForm></section></main>;
}
