import type { CSSProperties } from 'react';
import { addCompany, ownerSignOut, removeRates, resetPassword, saveRates, setActive } from '@/app/owner/actions';
import { ActionForm } from '@/components/action-form';
import { Dialog } from '@/components/dialog';
import { Icon } from '@/components/icon';
import { Stat } from '@/components/stat';
import { RateTable } from '@/components/rate-table';
import { COLORS } from '@/lib/colors';
import { monthName, thisMonth } from '@/lib/format';
import { panel, requireOwner } from '@/lib/owner';
import { currentAndNext, loadRates } from '@/lib/rates';

type Company = { id: number; name: string; place: string; color: string; active: boolean; since: string; workers: number };
type Login = { id: number; company_id: number; email: string; name: string; role: string };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const owner = await requireOwner();
  const showRates = (await searchParams).tab === 'rates';
  const companies: Company[] = (await panel.query(`SELECT c.id, c.name, c.place, c.color, c.active, to_char(c.created_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY') AS since, COALESCE(w.workers, 0) AS workers
    FROM company c LEFT JOIN panel_worker_counts() w ON w.company_id = c.id ORDER BY c.id`)).rows;
  const logins: Login[] = (await panel.query('SELECT id, company_id, email, name, role FROM app_user ORDER BY role, id')).rows;
  const rates = await loadRates(panel);
  const now = currentAndNext(rates)[0];
  const num = (name: string, label: string, value: number) => <label>{label}<input name={name} type="number" step="0.01" min="0" defaultValue={value} required /></label>;
  return (
    <div style={{ '--cloth': '#1d4fa8' } as CSSProperties}>
      <header className="top"><span className="logo"><Icon name="building" /></span><div><strong>Haazri owner panel</strong><span>Multi-company administration</span></div>
        <nav aria-label="Main"><a href="/owner" aria-current={showRates ? undefined : 'page'}>Companies</a><a href="/owner?tab=rates" aria-current={showRates ? 'page' : undefined}>PF and ESI rates</a></nav>
        <form action={ownerSignOut}><a href="/owner/password" title="Profile and security"><Icon name="user" /><span>{owner.name}</span></a><button>Sign out</button></form></header>
      <main className="page">
        <p className="strip"><Icon name="lock" /><span>This panel has no access to workers, attendance or pay. Those belong to each company.</span></p>
        {showRates ? <>
          <div className="title"><div><h1>PF and ESI rates</h1><p>Used by every company. Each month uses the rates in force on its first day, and approved months never change.</p></div>
            <div className="add"><Dialog primary button="Add rates" title="Add PF and ESI rates">
              <p>Get a CA to confirm the figures first. Using a month already in the list replaces its rates.</p>
              <ActionForm action={saveRates} button="Save rates for all companies">
                <label>Starts from<input name="month" type="month" placeholder="YYYY-MM" required /></label>
                {num('pf', 'PF rate, worker and employer each (%)', now.pfBps / 100)}
                {num('pfCeiling', 'PF wage ceiling (₹)', now.pfCeiling / 100)}
                {num('esiEmployee', 'ESI rate, worker (%)', now.esiEmployeeBps / 100)}
                {num('esiEmployer', 'ESI rate, employer (%)', now.esiEmployerBps / 100)}
                {num('esiCeiling', 'ESI wage ceiling (₹)', now.esiCeiling / 100)}
              </ActionForm></Dialog></div></div>
          <RateTable rates={rates} />
          {rates.filter((r) => r.from.slice(0, 7) > thisMonth()).map((r) => <ActionForm key={r.from} action={removeRates.bind(null, r.from)} button={`Remove rates from ${monthName(r.from)}`} />)}
        </> : <>
          <div className="title"><div><h1>Registered companies</h1><p>Add a company, pause its access or reset a password.</p></div>
            <div className="add"><Dialog primary button="Add company" title="Add a company">
              <p>This creates the company and its first admin login. The admin gets a temporary password and must change it at first sign-in.</p>
              <ActionForm action={addCompany} button="Create company">
                <label>Company name<input name="company" required maxLength={120} /></label>
                <label>Address<input name="place" required maxLength={120} /></label>
                <label>Register colour<select name="color">{COLORS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
                <label>Admin&apos;s name<input name="name" required maxLength={120} /></label>
                <label>Admin&apos;s email<input name="email" type="email" required maxLength={120} /></label>
              </ActionForm></Dialog></div></div>
          <dl className="totals three">
            <Stat label="Active companies" icon="check" value={companies.filter((c) => c.active).length} />
            <Stat label="Enrolled workers" icon="people" value={companies.reduce((n, c) => n + c.workers, 0)} />
            <Stat label="Paused companies" icon="pause" value={companies.filter((c) => !c.active).length} />
          </dl>
          <div className="scroll"><table className="ledger cards companies">
            <thead><tr><th scope="col">Company</th><th scope="col">Company admin</th><th scope="col">Workers</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
            <tbody>{companies.map((c) => {
              const users = logins.filter((u) => u.company_id === c.id);
              return <tr key={c.id}>
                <th scope="row">{c.name}<small>{c.place}, added {c.since}</small></th>
                <td data-label="Company admin">{users.filter((u) => u.role === 'admin').map((u) => <div key={u.id}>{u.email}</div>)}</td>
                <td data-label="Workers">{c.workers}</td>
                <td data-label="Status"><span className={`tag ${c.active ? 'good' : 'paused'}`}>{c.active ? 'Active' : 'Paused'}</span></td>
                <td className="acts" data-label="">
                  <Dialog button="Reset password" title={`Reset a password for ${c.name}`}>
                    <p>The user is signed out and gets a temporary password, which is shown here once.</p>
                    {users.map((u) => <div key={u.id} className="login"><p><b>{u.name}</b>, {u.role}<br />{u.email}</p>
                      <ActionForm action={resetPassword.bind(null, u.id)} button="Reset password" /></div>)}
                  </Dialog>
                  <Dialog key={String(c.active)} button={c.active ? 'Pause' : 'Resume'} title={`${c.active ? 'Pause' : 'Resume'} ${c.name}`}>
                    <p>{c.active ? 'Pausing signs everyone out and stops sign-in. No data is deleted.' : 'Resuming lets their users sign in again.'}</p>
                    <ActionForm action={setActive.bind(null, c.id, !c.active)} button={c.active ? 'Pause company' : 'Resume company'} />
                  </Dialog>
                </td>
              </tr>;
            })}</tbody>
          </table></div>
        </>}
      </main>
    </div>
  );
}
