import type { CSSProperties, ReactNode } from 'react';
import { signOut } from '@/app/actions';
import { Icon } from '@/components/icon';
import { Nav } from '@/components/nav';
import { requireUser } from '@/lib/auth';
import { dayName, monthName } from '@/lib/format';

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div style={{ '--cloth': user.color } as CSSProperties}>
      <header className="top">
        <span className="logo"><Icon name="register" /></span>
        <div><strong>{user.company_name}</strong><span>{user.place}</span></div>
        <Nav admin={user.role === 'admin'} />
        <form action={signOut}><a href="/password" title="Profile and security"><Icon name={user.role === 'auditor' ? 'eye' : 'user'} /><span>{user.name}</span></a><button>Sign out</button></form>
      </header>
      {user.role === 'auditor' && (
        <p className="strip"><Icon name="eye" /><span>Read-only access from {monthName(user.access_from!)} to {monthName(user.access_to!)}, until {dayName(user.expires_on!)}. These are the same records the company uses. Workers&apos; phone numbers are withheld.</span></p>
      )}
      <main className="page">{children}</main>
    </div>
  );
}
