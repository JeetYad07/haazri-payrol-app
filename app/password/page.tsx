import type { CSSProperties } from 'react';
import { redirect } from 'next/navigation';
import { changePassword } from '@/app/actions';
import { Profile } from '@/components/profile';
import { currentUser } from '@/lib/auth';
import { dayName, monthName } from '@/lib/format';
export default async function Page() {
  const user = await currentUser();
  if (!user) redirect('/login');
  const auditor = user.role === 'auditor';
  return <div style={{ '--cloth': user.color } as CSSProperties}><Profile name={user.name} email={user.email} role={auditor ? 'Auditor' : 'Company admin'}
    facts={[['Company', user.company_name], ['Access', auditor ? `Read only, ${monthName(user.access_from!)} to ${monthName(user.access_to!)}, until ${dayName(user.expires_on!)}` : 'Attendance, payroll, workers and settings']]}
    note={user.must_change ? 'You signed in with a temporary password. Choose your own to continue.' : 'Other devices will be signed out.'}
    action={changePassword} back={user.must_change ? undefined : ['/', 'Back without changing']} /></div>;
}
