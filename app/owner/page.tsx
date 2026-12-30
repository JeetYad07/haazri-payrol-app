import type { CSSProperties } from 'react';
import { addCompany, ownerSignOut, removeRates, resetPassword, saveRates, setActive } from '@/app/owner/actions';
import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/icon';
import { Stat } from '@/components/stat';
import { RateTable } from '@/components/rate-table';
import { COLORS } from '@/lib/colors';
import { monthName, thisMonth } from '@/lib/format';
import { panel, requireOwner } from '@/lib/owner';
import { currentAndNext, loadRates } from '@/lib/rates';

type Company = { id: number; name: string; place: string; color: string; active: boolean; since: string; workers: number };
type Login = { id: number; company_id: number; email: string; name: string; role: string };
export default async function Page() {
  const owner = await requireOwner();
  const companies: Company[] = (await panel.query(`SELECT c.id, c.name, c.place, c.color, c.active, to_char(c.created_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY') AS since, COALESCE(w.workers, 0) AS workers
    FROM company c LEFT JOIN panel_worker_counts() w ON w.company_id = c.id ORDER BY c.id`)).rows;
  const logins: Login[] = (await panel.query('SELECT id, company_id, email, name, role FROM app_user ORDER BY role, id')).rows;
  const rates = await loadRates(panel);
  const now = currentAndNext(rates)[0];
  const num = (name: string, label: string, value: number) => <label>{label}<input name={name} type="number" step="0.01" min="0" defaultValue={value} required /></label>;
  return (
    <div style={{ '--cloth': '#9a3412' } as CSSProperties}>
      <header className="top"><span className="logo"><Icon name="building" /></span><div><strong>Haazri owner panel</strong><span>Client companies</span></div>
        <nav aria-label="Main"><a href="#companies">Companies</a><a href="#rates">PF and ESI rates</a></nav>
        <form action={ownerSignOut}><a href="/owner/password" title="Profile and security"><Icon name="user" /><span>{owner.name}</span></a><button>Sign out</button></form></header>
      <main className="page">
        <p className="strip"><Icon name="lock" /><span>You can manage accounts here. Workers, attendance and pay belong to each company and are not available in this panel.</span></p>
        <h1 id="companies">Companies</h1>
        <dl className="totals">
          <Stat label="Active companies" icon="check" value={companies.filter((c) => c.active).length} />
          <Stat label="Workers in all" icon="people" value={companies.reduce((n, c) => n + c.workers, 0)} />
          <Stat label="Paused companies" icon="pause" value={companies.filter((c) => !c.active).length} />
        </dl>
        <ul className="companies">{companies.map((c) => (
          <li key={c.id} style={{ borderLeftColor: c.color }}>
            <h2>{c.name}</h2>
            <p>{c.place}<br />{c.workers} workers, added {c.since}. <span className={c.active ? 'good' : 'bad'}>{c.active ? 'Active' : 'Paused'}</span></p>
            <details><summary>Manage logins and access</summary>
              {logins.filter((u) => u.company_id === c.id).map((u) => <div key={u.id} className="login"><p><b>{u.name}</b>, {u.role}<br />{u.email}</p>
                <ActionForm action={resetPassword.bind(null, u.id)} button="Reset password" /></div>)}
              <p>{c.active ? 'Pausing signs everyone out and stops sign-in. No data is deleted.' : 'Resuming lets their users sign in again.'}</p>
              <ActionForm action={setActive.bind(null, c.id, !c.active)} button={c.active ? 'Pause company' : 'Resume company'} />
            </details>
          </li>))}</ul>
        <section className="card"><h2>Add a company</h2>
          <ActionForm action={addCompany} button="Add company">
            <label>Company name<input name="company" required maxLength={120} /></label>
            <label>Address<input name="place" required maxLength={120} /></label>
            <label>Register colour<select name="color">{COLORS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
            <label>Admin&apos;s name<input name="name" required maxLength={120} /></label>
            <label>Admin&apos;s email<input name="email" type="email" required maxLength={120} /></label>
          </ActionForm></section>
        <section id="rates"><h2>PF and ESI rates</h2>
          <p>Used by every company. Each month is calculated with the rates in force on its first day, and approved months never change.</p>
          <RateTable rates={rates} />
          {rates.filter((r) => r.from.slice(0, 7) > thisMonth()).map((r) => <ActionForm key={r.from} action={removeRates.bind(null, r.from)} button={`Remove rates from ${monthName(r.from)}`} />)}
          <details><summary>Set rates from a month</summary>
            <p>Get a CA to confirm the figures first. Using a month already in the list replaces its rates.</p>
            <ActionForm action={saveRates} button="Save rates for all companies">
              <label>Starts from<input name="month" type="month" placeholder="YYYY-MM" required /></label>
              {num('pf', 'PF rate, worker and employer each (%)', now.pfBps / 100)}
              {num('pfCeiling', 'PF wage ceiling (₹)', now.pfCeiling / 100)}
              {num('esiEmployee', 'ESI rate, worker (%)', now.esiEmployeeBps / 100)}
              {num('esiEmployer', 'ESI rate, employer (%)', now.esiEmployerBps / 100)}
              {num('esiCeiling', 'ESI wage ceiling (₹)', now.esiCeiling / 100)}
            </ActionForm></details></section>
      </main>
    </div>
  );
}
