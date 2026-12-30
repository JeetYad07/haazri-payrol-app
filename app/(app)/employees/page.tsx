import { addWorker, changeRate } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { Filterable } from '@/components/filterable';
import { Stat } from '@/components/stat';
import { requireAdmin } from '@/lib/auth';
import { forCompany } from '@/lib/db';
import { amount, dayName, rupees, today } from '@/lib/format';

export default async function Page() {
  const user = await requireAdmin();
  const rows = await forCompany(user, async (db) => (await db.query(
    `SELECT e.*, r.amount, r.effective_from FROM employee e
     JOIN LATERAL (SELECT amount, effective_from FROM salary_rate WHERE employee_id = e.id ORDER BY (effective_from <= $2) DESC, CASE WHEN effective_from <= $2 THEN effective_from END DESC, effective_from LIMIT 1) r ON true
     WHERE e.company_id = $1 ORDER BY e.code`, [user.company_id, today()])).rows);
  const paid = (type: string) => rows.filter((w) => w.pay_type === type), sum = (list: typeof rows) => list.reduce((n, w) => n + Number(w.amount), 0);
  return (
    <>
      <h1>Workers</h1>
      <dl className="totals">
        <Stat label="Workers" icon="people" value={rows.length}>On the register</Stat>
        <Stat label="Paid by the month" icon="calendar" value={paid('monthly').length}>{rupees(sum(paid('monthly')))} gross a month</Stat>
        <Stat label="Paid by the day" icon="money" value={paid('daily').length}>{rupees(sum(paid('daily')))} gross a day</Stat>
      </dl>
      <Filterable title="Register of workers"><div className="scroll"><table className="ledger cards">
        <thead><tr><th scope="col">Worker</th><th scope="col">Phone</th><th scope="col">Joined</th><th scope="col">Pay in rupees</th><th scope="col">Pay since</th></tr></thead>
        <tbody>{rows.map((w) => <tr key={w.id}><th scope="row">{w.name}<small>{w.code} · {w.trade}</small></th><td data-label="Phone">{w.phone}</td><td data-label="Joined">{dayName(w.joined_on)}</td><td className="main" data-label="Pay in rupees">{amount(w.amount)}<small>per {w.pay_type === 'daily' ? 'day' : 'month'}</small></td><td data-label="Pay since">{dayName(w.effective_from)}</td></tr>)}</tbody>
      </table></div></Filterable>
      <div className="pair">
        <section className="card"><h2>Add a worker</h2><ActionForm action={addWorker} button="Add worker">
          <label>Name<input name="name" required maxLength={120} /></label>
          <label>Worker code<input name="code" required maxLength={20} placeholder={`W${String(rows.length + 1).padStart(2, '0')}`} /></label>
          <label>Type of work<input name="trade" required maxLength={120} /></label>
          <label>Phone<input name="phone" type="tel" maxLength={20} /></label>
          <label>Paid by<select name="pay_type"><option value="daily">Day</option><option value="monthly">Month</option></select></label>
          <label>Gross pay per day or month<input name="rate" type="number" min="1" step="0.01" required /></label>
          <label>Joining date<input name="joined_on" type="date" defaultValue={today()} required /></label>
        </ActionForm></section>
        <section className="card"><h2>Change pay</h2><p>Earlier days keep the old pay.</p><ActionForm action={changeRate} button="Save new pay">
          <label>Worker<select name="employee">{rows.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
          <label>New gross pay<input name="rate" type="number" min="1" step="0.01" required /></label>
          <label>Starts on<input name="effective_from" type="date" defaultValue={today()} required /></label>
        </ActionForm></section>
      </div>
    </>
  );
}
