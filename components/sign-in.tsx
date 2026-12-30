import Link from 'next/link';
import { signIn } from '@/app/actions';
import { ActionForm } from './action-form';
import { Icon } from './icon';
import { PasswordField } from './password-field';

export function SignIn({ role }: { role: 'admin' | 'auditor' }) {
  const admin = role === 'admin';
  return (
    <main className="signin">
      <div className="brand"><span className="logo"><Icon name="register" /></span><h1>Haazri</h1><p>Attendance and payroll register</p></div>
      <section className="card">
        <nav className="segment" aria-label="Who is signing in">
          <Link href="/admin/login" aria-current={admin ? 'page' : undefined}>Company admin</Link>
          <Link href="/login" aria-current={admin ? undefined : 'page'}>Auditor</Link>
        </nav>
        <p>{admin ? 'Mark attendance, approve payroll and record payments.' : 'Read-only access to approved payroll for the months you were given.'}</p>
        <ActionForm action={signIn.bind(null, role)} button={admin ? 'Sign in as admin' : 'Sign in as auditor'}>
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <PasswordField />
        </ActionForm>
      </section>
      <p className="hint">Forgot your password? Ask Haazri support for a temporary one.</p>
    </main>
  );
}
