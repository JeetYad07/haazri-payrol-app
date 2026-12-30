import { addAuditor, saveAuditor, saveSettings } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { RateTable } from '@/components/rate-table';
import { requireAdmin } from '@/lib/auth';
import { COLORS } from '@/lib/colors';
import { forCompany } from '@/lib/db';
import { currentAndNext, loadRates } from '@/lib/rates';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default async function Page() {
  const user = await requireAdmin();
  const s = user.settings;
  const auditors = await forCompany(user, async (db) => (await db.query(
    "SELECT id, name, email, access_from, access_to, expires_on FROM app_user WHERE company_id = $1 AND role = 'auditor' ORDER BY id", [user.company_id])).rows);
  const rates = currentAndNext(await forCompany(user, loadRates));
  const num = (name: string, label: string, value: number, step = '0.01') => <label>{label}<input name={name} type="number" step={step} defaultValue={value} required /></label>;
  return (
    <>
      <h1>Settings</h1>
      <div className="pair">
        <section className="card"><h2>Company and pay rules</h2><ActionForm action={saveSettings} button="Save settings">
          <label>Company name<input name="name" defaultValue={user.company_name} required maxLength={120} /></label>
          <label>Address<input name="place" defaultValue={user.place} required maxLength={120} /></label>
          <label>Register colour<select name="color" defaultValue={user.color}>{COLORS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
          <label>Weekly off<select name="weeklyOff" defaultValue={s.weeklyOff}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
          {num('shiftHours', 'Hours in a shift', s.shiftHours, '0.5')}
          {num('otMultiplier', 'Overtime rate (times normal pay)', s.otMultiplier, '0.1')}
        </ActionForm>
        </section>
        <section className="card"><h2>Auditor access</h2>
          <p>The auditor sees the full wage register for these months, including deductions and what was paid. They cannot change anything, and phone numbers stay hidden.</p>
          {auditors.map((a) => <ActionForm key={a.id} action={saveAuditor} button="Save access">
            <p><b>{a.name}</b><br />{a.email}</p><input type="hidden" name="id" value={a.id} />
            <label>From<input name="from" type="date" defaultValue={a.access_from} required /></label>
            <label>To<input name="to" type="date" defaultValue={a.access_to} required /></label>
            <label>Sign-in stops after<input name="expires_on" type="date" defaultValue={a.expires_on} required /></label>
          </ActionForm>)}
          <details><summary>Add an auditor</summary><ActionForm action={addAuditor} button="Add auditor">
            <label>Name<input name="name" required maxLength={120} /></label>
            <label>Email<input name="email" type="email" required maxLength={120} /></label>
            <label>From<input name="from" type="date" required /></label>
            <label>To<input name="to" type="date" required /></label>
            <label>Sign-in stops after<input name="expires_on" type="date" required /></label>
          </ActionForm></details></section>
      </div>
      <section>
          <h2>PF and ESI rates</h2>
          <p>Set by Haazri for every company, because these come from the government. Contact support if one looks wrong.</p>
          <RateTable rates={rates} />
      </section>
    </>
  );
}
