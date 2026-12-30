import Link from 'next/link';
import { signIn } from '@/app/actions';
import { ActionForm } from './action-form';

const ROWS = ['PPPPPPOPPHPPPOPPPPAPOPPPPPPOPP', 'PPAPPPOPPPPPPOPLLPPPOPPPHPPOPP', 'PPPPHPOPPPPPAOPPPPPPOPPPPPPOPA', 'PLPPPPOPPPPPPOPPPAPPOPHPPPPOPP', 'PPPPPPOAPPPPPOPPPPPPOPPPPLPOPP', 'PPPHPPOPPPPPPOPPPPPPOPPAPPPOPP'];

export function SignIn({ role }: { role: 'admin' | 'auditor' }) {
  const admin = role === 'admin';
  return (
    <main className="signin">
      <section className="cover">
        <p className="brand">Haazri</p>
        <div className="cover-grid" aria-hidden="true">
          {ROWS.map((r, i) => <div key={i}>{[...r].map((m, j) => <span key={j} className={`m-${m}`}>{m}</span>)}</div>)}
        </div>
        <p className="cover-line">The attendance register that works out the wages.</p>
      </section>
      <section className="signin-form">
        <h1>{admin ? 'Admin sign in' : 'Auditor sign in'}</h1>
        <p>{admin ? 'Mark attendance, approve payroll and record payments.' : 'Read-only access to approved payroll for the months you were given.'}</p>
        <ActionForm action={signIn.bind(null, role)} button="Sign in">
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        </ActionForm>
        <p>{admin ? <Link href="/login">Sign in as an auditor</Link> : <Link href="/admin/login">Sign in as an admin</Link>}</p>
      </section>
    </main>
  );
}
