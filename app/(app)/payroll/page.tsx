import { approve, cancel, correctPay, recordDeposit, recordPayment } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { MonthNav } from '@/components/month-nav';
import { pickMonth, requireUser } from '@/lib/auth';
import { forCompany } from '@/lib/db';
import { amount, dayName, monthName, onDay, rupees, today } from '@/lib/format';
import { daysOf, MARKS } from '@/lib/payroll';
import { loadDraft, loadLocked } from '@/lib/store';

export default async function Page({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  const admin = user.role === 'admin';
  const month = pickMonth(user, (await searchParams).month);
  const data = await forCompany(user, async (db) =>
    (await loadLocked(db, user.company_id, month)) ?? (admin ? loadDraft(db, user.company_id, month) : null));
  const heading = <MonthNav user={user} month={month} path="/payroll" />;
  if (!data) return <>{heading}<p>The company has not approved this month&apos;s payroll yet. It will appear here once it does.</p></>;

  const { run, rows, settings: s, deposits, payments, corrections } = data;
  const total = (f: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + f(r), 0);
  const net = total((r) => r.pay.net), paid = total((r) => r.paid), missing = total((r) => r.missing);
  const dues = [
    { kind: 'PF', worker: total((r) => r.pay.pf), employer: total((r) => r.pay.employerPf) },
    { kind: 'ESI', worker: total((r) => r.pay.esi), employer: total((r) => r.pay.employerEsi) },
  ].map((d) => ({ ...d, deposited: deposits.filter((x) => x.kind === d.kind && !x.cancelled).reduce((n, x) => n + x.amount, 0) }));
  const difference = (due: number, done: number) => due === done
    ? <span className="good">Matches</span>
    : <span className="bad">{amount(Math.abs(due - done))} {done < due ? 'short' : 'over'}</span>;

  const status = (kind: 'payment' | 'deposit', x: { id: number; cancelled: string | null; cancelledBy: string | null; cancelledAt: Date | null }) => x.cancelled
    ? <span className="bad">Cancelled by {x.cancelledBy} on {onDay(x.cancelledAt!)}: {x.cancelled}</span>
    : admin ? <details><summary>Entered by mistake?</summary><ActionForm action={cancel.bind(null, kind, x.id)} button="Cancel this entry">
        <label>Reason<input name="reason" required maxLength={120} /></label></ActionForm></details> : 'Recorded';
  const days = daysOf(month);
  const workerPick = <label>Worker<select name="item">{rows.map((r) => <option key={r.itemId} value={r.itemId ?? ''}>{r.pay.name}</option>)}</select></label>;

  return (
    <>
      {heading}
      <p className="state">{run
        ? <>Approved by {run.approvedBy} on {onDay(run.approvedAt)}. These figures are locked.{corrections.length > 0 && ` ${corrections.length} later correction${corrections.length === 1 ? ' is' : 's are'} included and listed below.`}</>
        : <>Draft. It follows the attendance register until you approve it.</>}</p>

      <div className="scroll">
        <table className="ledger">
          <caption>Wage register, amounts in rupees</caption>
          <thead><tr><th scope="col">Worker</th><th scope="col">Rate</th><th scope="col">Paid days</th><th scope="col">OT hours</th><th scope="col">Earned</th><th scope="col">Overtime</th><th scope="col">Gross</th><th scope="col">PF</th><th scope="col">ESI</th><th scope="col">Net pay</th>
            {run ? <><th scope="col">Paid</th><th scope="col">Difference</th><th scope="col">Payslip</th></> : <th scope="col">Blank days</th>}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.pay.code}><th scope="row">{r.pay.name}<small>{r.pay.code}, {r.pay.trade}</small></th>
              <td>{amount(r.pay.rate)}<small>per {r.pay.payType === 'daily' ? 'day' : 'month'}</small></td><td>{r.pay.payableDays}</td><td>{r.pay.otMinutes / 60}</td>
              <td>{amount(r.pay.earned)}</td><td>{amount(r.pay.overtime)}</td><td><b>{amount(r.pay.gross)}</b></td><td>{amount(r.pay.pf)}</td><td>{amount(r.pay.esi)}</td><td><b>{amount(r.pay.net)}</b>{r.pay.net !== r.original.net && <small>was {amount(r.original.net)}</small>}</td>
              {run ? <><td>{amount(r.paid)}</td><td>{difference(r.pay.net, r.paid)}</td><td><a href={`/payslip/${r.itemId}`}>PDF</a></td></>
                : <td className={r.missing ? 'bad' : ''}>{r.missing}</td>}</tr>))}
          </tbody>
          <tfoot><tr><th scope="row">Total</th><td /><td /><td /><td>{amount(total((r) => r.pay.earned))}</td><td>{amount(total((r) => r.pay.overtime))}</td><td>{amount(total((r) => r.pay.gross))}</td><td>{amount(dues[0].worker)}</td><td>{amount(dues[1].worker)}</td><td>{amount(net)}</td>
            {run ? <><td>{amount(paid)}</td><td>{net === paid && rows.some((r) => r.pay.net !== r.paid) ? <span className="bad">See rows</span> : difference(net, paid)}</td><td /></> : <td>{missing}</td>}</tr></tfoot>
        </table>
      </div>

      {payments.length > 0 && <details><summary>Salary payments and references ({payments.length})</summary>
        <div className="scroll"><table className="ledger">
          <thead><tr><th scope="col">Worker</th><th scope="col">Amount</th><th scope="col">Method</th><th scope="col">Reference</th><th scope="col">Paid on</th><th scope="col">Status</th></tr></thead>
          <tbody>{payments.map((p) => <tr key={p.id} className={p.cancelled ? 'cancelled' : undefined}><th scope="row">{p.name}</th><td>{amount(p.amount)}</td><td>{p.method}</td><td>{p.reference}</td><td>{dayName(p.paid_on)}</td><td>{status('payment', p)}</td></tr>)}</tbody>
        </table></div></details>}

      {!run && admin && <section><h2>Approve {monthName(month)}</h2>
        {missing ? <p>{missing} attendance entries are blank. Fill them in before approving.</p>
          : <><p>Approving locks this month&apos;s attendance and pay. It cannot be undone.</p><ActionForm action={approve.bind(null, month)} button="Approve and lock payroll" /></>}
      </section>}

      <section><h2>PF and ESI</h2>
        <div className="scroll"><table className="ledger">
          <thead><tr><th scope="col">Fund</th><th scope="col">From workers</th><th scope="col">From employer</th><th scope="col">Total due</th>{run && <><th scope="col">Deposited</th><th scope="col">Difference</th></>}</tr></thead>
          <tbody>{dues.map((d) => <tr key={d.kind}><th scope="row">{d.kind}</th><td>{amount(d.worker)}</td><td>{amount(d.employer)}</td><td><b>{amount(d.worker + d.employer)}</b></td>{run && <><td>{amount(d.deposited)}</td><td>{difference(d.worker + d.employer, d.deposited)}</td></>}</tr>)}</tbody>
        </table></div>
        {deposits.length > 0 && <ul className="plain deposits">{deposits.map((d) => <li key={d.id}><span className={d.cancelled ? 'struck' : undefined}>{d.kind}: {rupees(d.amount)} on {dayName(d.paid_on)}, challan {d.reference}</span> {status('deposit', d)}</li>)}</ul>}
        <p className="hint">Rules used: PF {s.pfBps / 100}% on earnings up to {rupees(s.pfCeiling)}. ESI {s.esiEmployeeBps / 100}% worker and {s.esiEmployerBps / 100}% employer when pay is up to {rupees(s.esiCeiling)}. Overtime {s.otMultiplier}× on a {s.shiftHours}-hour shift. Demo rules, not yet checked by a CA.</p>
      </section>

      {corrections.length > 0 && <section><h2>Corrections after approval</h2>
        <div className="scroll"><table className="ledger corrections">
          <thead><tr><th scope="col">Worker</th><th scope="col">What changed</th><th scope="col">Gross</th><th scope="col">Net pay</th><th scope="col">Reason</th><th scope="col">By</th></tr></thead>
          <tbody>{corrections.map((c) => <tr key={c.id}><th scope="row">{c.after.name}</th>
            <td>{dayName(c.change.day)}: {c.change.kind === 'pay' ? `pay from this date ${rupees(c.change.amount)}` : `${MARKS[c.change.mark]}${c.change.ot ? `, ${c.change.ot / 60} h overtime` : ''}`}</td>
            <td>{amount(c.before.gross)} to {amount(c.after.gross)}</td><td>{amount(c.before.net)} to <b>{amount(c.after.net)}</b></td><td className="wrap">{c.reason}</td><td>{c.by}<small>{onDay(c.at)}</small></td></tr>)}</tbody>
        </table></div></section>}

      {run && admin && <div className="pair">
        <section><h2>Record salary payment</h2>
          <ActionForm action={recordPayment.bind(null, month)} button="Record payment">
            <label>Worker<select name="item"><option value="all">Everyone still unpaid</option>{rows.map((r) => <option key={r.itemId} value={r.itemId!}>{r.pay.name}</option>)}</select></label>
            <label>Amount for one worker<input name="amount" type="number" step="0.01" min="1" placeholder="Leave blank to pay the balance" /></label>
            <label>Method<select name="method"><option>Bank transfer</option><option>UPI</option><option>Cheque</option><option>Cash</option></select></label>
            <label>Reference or voucher number<input name="reference" required maxLength={120} /></label>
            <label>Paid on<input name="paid_on" type="date" defaultValue={today()} max={today()} required /></label>
          </ActionForm></section>
        <section><h2>Record PF or ESI deposit</h2>
          <ActionForm action={recordDeposit.bind(null, month)} button="Record deposit">
            <label>Fund<select name="kind"><option>PF</option><option>ESI</option></select></label>
            <label>Amount<input name="amount" type="number" step="0.01" min="1" required /></label>
            <label>Challan number<input name="reference" required maxLength={120} /></label>
            <label>Deposited on<input name="paid_on" type="date" defaultValue={today()} max={today()} required /></label>
          </ActionForm></section>
      </div>}

      {run && admin && <section><h2>Fix a mistake in this month</h2>
        <p>The approved record stays as it was. Your correction is added beside it with your name and reason, and the auditor sees both. PF, ESI and net pay are worked out again with this month&apos;s rates.</p>
        <div className="pair">
          <details><summary>Correct attendance or overtime</summary><ActionForm action={correctPay.bind(null, month, 'attendance')} button="Add attendance correction">
            {workerPick}
            <label>Date<input name="day" type="date" min={days[0]} max={days.at(-1)} defaultValue={days[0]} required /></label>
            <label>Correct attendance<select name="mark">{Object.entries(MARKS).map(([m, label]) => <option key={m} value={m}>{label}</option>)}</select></label>
            <label>Correct overtime hours that day<input name="ot" type="number" min="0" max="12" step="0.5" defaultValue="0" required /></label>
            <label>Reason<input name="reason" required maxLength={120} /></label>
          </ActionForm></details>
          <details><summary>Correct a pay rate</summary><ActionForm action={correctPay.bind(null, month, 'pay')} button="Add pay correction">
            {workerPick}
            <label>Correct gross pay per day or month<input name="amount" type="number" min="1" step="0.01" required /></label>
            <label>From<input name="day" type="date" min={days[0]} max={days.at(-1)} defaultValue={days[0]} required /></label>
            <label>Reason<input name="reason" required maxLength={120} /></label>
            <p className="hint">This changes {monthName(month)} only. For later months, use Change pay on the Workers page.</p>
          </ActionForm></details>
        </div></section>}
    </>
  );
}
