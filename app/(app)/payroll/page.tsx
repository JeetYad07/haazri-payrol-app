import { approve, cancel, correctPay, payEach, payEveryone, recordDeposit } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import Link from 'next/link';
import { Filterable } from '@/components/filterable';
import { Icon } from '@/components/icon';
import { Stat } from '@/components/stat';
import { MonthNav } from '@/components/month-nav';
import { pickMonth, requireUser } from '@/lib/auth';
import { RecordedNow } from '@/components/recorded-now';
import { correctedWorkers } from '@/lib/corrections';
import { forCompany } from '@/lib/db';
import { amount, dayName, monthName, onDay, rupees, today } from '@/lib/format';
import { daysOf, employedOn, MARKS } from '@/lib/payroll';
import { loadDraft, loadLocked } from '@/lib/store';

const TABS = { wages: 'Wages', payments: 'Payments', funds: 'PF and ESI', corrections: 'Corrections' };
type Tab = keyof typeof TABS;

export default async function Page({ searchParams }: { searchParams: Promise<{ month?: string; tab?: string }> }) {
  const user = await requireUser();
  const admin = user.role === 'admin';
  const query = await searchParams;
  const month = pickMonth(user, query.month);
  const tab: Tab = query.tab && Object.hasOwn(TABS, query.tab) ? query.tab as Tab : 'wages';
  const data = await forCompany(user, async (db) =>
    (await loadLocked(db, user.company_id, month)) ?? (admin ? loadDraft(db, user.company_id, month) : null));
  const heading = <MonthNav user={user} month={month} path="/payroll" tab={tab === 'wages' ? undefined : tab} />;
  if (!data) return <>{heading}<p>The company has not approved this month&apos;s payroll yet. It will appear here once it does.</p></>;

  // What is on record for each worker and day, shown while choosing a correction.
  const marks: Record<string, Record<string, string>> = {}, pays: Record<string, Record<string, string>> = {};
  if (admin && data.run && tab === 'corrections') {
    const workers = await forCompany(user, (db) => correctedWorkers(db, user.company_id, month));
    for (const { itemId, pay } of data.rows) {
      const w = workers.find((x) => x.code === pay.code), id = String(itemId);
      marks[id] = {}; pays[id] = {};
      if (w) for (const day of daysOf(month)) {
        if (!employedOn(w, day)) continue;
        const m = w.marks[day], rate = w.rates.filter((x) => x.from <= day).sort((a, b) => a.from.localeCompare(b.from)).at(-1);
        if (m) marks[id][day] = `${MARKS[m.mark]}${m.ot ? `, ${m.ot / 60} h overtime` : ''}`;
        if (rate) pays[id][day] = `${rupees(rate.amount)} per ${pay.payType === 'daily' ? 'day' : 'month'}`;
      }
    }
  }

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
  const owed = rows.reduce((n, r) => n + Math.max(0, r.pay.net - r.paid), 0), extra = rows.reduce((n, r) => n + Math.max(0, r.paid - r.pay.net), 0);
  const verdict = (left: number, over: number, started: boolean, words: { none: string; left: string; done: string }) =>
    left && !started ? <span className="wait">{words.none}</span>
      : left || over ? <span className="bad">{[left && `${amount(left)} ${words.left}`, over && `${amount(over)} too much`].filter(Boolean).join(', ')}</span>
      : <span className="good">{words.done}</span>;
  const fundWords = { none: 'Not deposited yet', left: 'left to deposit', done: 'Deposited' };
  // Several workers paid by one transfer show as a single line that opens.
  const groups = [...Map.groupBy(payments.filter((p) => !p.cancelled), (p) => [p.method, p.reference, p.paid_on].join('|')).values()].filter((g) => g.length > 1);
  const grouped = new Set(groups.flat().map((p) => p.id));
  const single = payments.filter((p) => !grouped.has(p.id));
  const paymentTable = (list: typeof payments) => <div className="scroll"><table className="ledger cards paid">
    <thead><tr><th scope="col">Worker</th><th scope="col">Amount</th><th scope="col">Method</th><th scope="col">Reference</th><th scope="col">Paid on</th><th scope="col">Status</th></tr></thead>
    <tbody>{list.map((p) => <tr key={p.id} className={p.cancelled ? 'cancelled' : undefined}><th scope="row">{p.name}</th><td className="main" data-label="Amount">{amount(p.amount)}</td><td data-label="Method">{p.method}</td><td data-label="Reference">{p.reference}</td><td data-label="Paid on">{dayName(p.paid_on)}</td><td className="full" data-label="Status">{status('payment', p)}</td></tr>)}</tbody>
  </table></div>;
  const paidOn = <label>Paid on<input name="paid_on" type="date" defaultValue={today()} max={today()} required /></label>;
  const unpaid = rows.filter((r) => r.pay.net > r.paid), settled = rows.filter((r) => r.pay.net <= r.paid);
  const payRow = (r: (typeof rows)[number]) => { const due = Math.max(0, r.pay.net - r.paid); return <li key={`${r.itemId}-${due}`}>
    <div>{r.pay.name}<small>{due ? `${amount(due)} to pay` : 'Paid in full'}</small></div>
    <label>Amount<input name={`amount-${r.itemId}`} type="number" step="0.01" min="1" defaultValue={due ? (due / 100).toFixed(2) : ''} /></label>
    <label>Reference<input name={`reference-${r.itemId}`} maxLength={120} /></label></li>; };
  const days = daysOf(month);
  const workerPick = <label>Worker<select name="item">{rows.map((r) => <option key={r.itemId} value={r.itemId ?? ''}>{r.pay.name}</option>)}</select></label>;

  const gaps = dues.map((d) => ({ kind: d.kind, left: Math.max(0, d.worker + d.employer - d.deposited) }));
  const open = owed + gaps.reduce((n, g) => n + g.left, 0);
  const lists = [owed && `Salaries ${rupees(owed)}`, ...gaps.map((g) => g.left && `${g.kind} ${rupees(g.left)}`)].filter(Boolean).join(', ');
  const gross = total((r) => r.pay.gross), employer = dues[0].employer + dues[1].employer;

  return (
    <>
      <p className="strip"><Icon name={run ? 'lock' : 'clock'} /><span>{run
        ? <>Approved by {run.approvedBy} on {onDay(run.approvedAt)}. These figures are locked.{corrections.length > 0 && ` ${corrections.length} later correction${corrections.length === 1 ? ' is' : 's are'} included.`}</>
        : <>Draft. It follows the attendance register until you approve it.</>}</span></p>

      <div className="head">{heading}<span className={`tag ${run ? 'm-P' : 'm-H'}`}>{run ? 'Locked' : 'Draft'}</span>
        {run && <nav className="tabs segment" aria-label="Payroll sections">{Object.entries(TABS).map(([key, label]) =>
          <Link key={key} href={`/payroll?month=${month}&tab=${key}`} scroll={false} aria-current={key === tab ? 'page' : undefined}>{label}{key === 'corrections' && corrections.length > 0 && ` (${corrections.length})`}</Link>)}</nav>}</div>

      {!run && missing > 0 && <div className="alert soft"><Icon name="calendar" /><div><b>{missing} attendance entries are blank in {monthName(month)}</b><p>Payroll can be approved once every day is marked.</p></div><Link className="button" href={`/attendance?month=${month}`}>Review attendance</Link></div>}
      {!run && <dl className="totals">
        <Stat label="Earned gross" icon="money" value={rupees(gross)}>{rows.length} workers</Stat>
        <Stat label="Worker deductions" icon="register" value={rupees(dues[0].worker + dues[1].worker)}>PF {amount(dues[0].worker)}, ESI {amount(dues[1].worker)}</Stat>
        <Stat label="Net pay" icon="check" value={rupees(net)}>Take-home for workers</Stat>
        <Stat label="Company cost" icon="building" value={rupees(gross + employer)}>Gross plus {amount(employer)} company PF and ESI</Stat>
      </dl>}

      {run && <>
        <dl className="totals">
          <Stat label="Net pay" icon="money" value={rupees(net)}>{verdict(owed, extra, paid > 0, { none: 'Not paid yet', left: 'left to pay', done: 'Paid in full' })}</Stat>
          {dues.map((d) => { const due = d.worker + d.employer; return <Stat key={d.kind} label={d.kind} icon="building" value={rupees(due)}>{verdict(Math.max(0, due - d.deposited), Math.max(0, d.deposited - due), d.deposited > 0, fundWords)}</Stat>; })}
          <Stat label="Still open" icon={open ? 'alert' : 'check'} value={rupees(open)}>{open ? <span className="wait">To pay or deposit</span> : <span className="good">Nothing left</span>}</Stat>
        </dl>
        {open > 0 && <div className="alert"><Icon name="alert" /><div><b>{rupees(open)} is not paid or deposited yet for {monthName(month)}</b><p>{lists}.</p></div><span className="tag">{admin ? 'Auditor sees this too' : 'Company sees this too'}</span></div>}
      </>}

      {(!run || tab === 'wages') && <>
      <Filterable title="Wage register"><div className="scroll">
        <table className="ledger cards">
          <caption>Amounts in rupees</caption>
          <thead><tr><th scope="col">Worker</th><th scope="col">Rate</th><th scope="col">Paid days</th><th scope="col">OT hours</th><th scope="col">Earned</th><th scope="col">Overtime</th><th scope="col">Gross</th><th scope="col">PF</th><th scope="col">ESI</th><th scope="col">Net pay</th>
            {run ? <><th scope="col">Paid</th><th scope="col">Difference</th><th scope="col">Payslip</th></> : <th scope="col">Blank days</th>}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.pay.code}><th scope="row">{r.pay.name}<small>{r.pay.code} · {r.pay.trade}</small></th>
              <td data-label="Rate">{amount(r.pay.rate)}<small>per {r.pay.payType === 'daily' ? 'day' : 'month'}</small></td><td data-label="Paid days">{r.pay.payableDays}</td><td data-label="OT hours">{r.pay.otMinutes / 60}</td>
              <td data-label="Earned">{amount(r.pay.earned)}</td><td data-label="Overtime">{amount(r.pay.overtime)}</td><td data-label="Gross"><b>{amount(r.pay.gross)}</b></td><td data-label="PF">{amount(r.pay.pf)}</td><td data-label="ESI">{amount(r.pay.esi)}</td><td className="main" data-label="Net pay"><b>{amount(r.pay.net)}</b>{r.pay.net !== r.original.net && <small>was {amount(r.original.net)}</small>}</td>
              {run ? <><td data-label="Paid">{amount(r.paid)}</td><td data-label="Difference">{difference(r.pay.net, r.paid)}</td><td data-label="Payslip"><a href={`/payslip/${r.itemId}`}>PDF</a></td></>
                : <td data-label="Blank days" className={r.missing ? 'bad' : ''}>{r.missing}</td>}</tr>))}
          </tbody>
          <tfoot><tr><th scope="row">Total</th><td /><td /><td /><td data-label="Earned">{amount(total((r) => r.pay.earned))}</td><td data-label="Overtime">{amount(total((r) => r.pay.overtime))}</td><td data-label="Gross">{amount(total((r) => r.pay.gross))}</td><td data-label="PF">{amount(dues[0].worker)}</td><td data-label="ESI">{amount(dues[1].worker)}</td><td className="main" data-label="Net pay">{amount(net)}</td>
            {run ? <><td data-label="Paid">{amount(paid)}</td><td data-label="Difference">{net === paid && rows.some((r) => r.pay.net !== r.paid) ? <span className="bad">See rows</span> : difference(net, paid)}</td><td /></> : <td data-label="Blank days">{missing}</td>}</tr></tfoot>
        </table>
      </div></Filterable>
      <p className="hint">Rules used: PF {s.pfBps / 100}% on earnings up to {rupees(s.pfCeiling)}. ESI {s.esiEmployeeBps / 100}% worker and {s.esiEmployerBps / 100}% employer when pay is up to {rupees(s.esiCeiling)}. Overtime {s.otMultiplier}× on a {s.shiftHours}-hour shift. Demo rules, not yet checked by a CA.</p>
      </>}

      {!run && admin && <section><h2>Approve {monthName(month)}</h2>
        {missing ? <p>{missing} attendance entries are blank. Fill them in before approving.</p>
          : <><p>Approving locks this month&apos;s attendance and pay. It cannot be undone.</p><ActionForm action={approve.bind(null, month)} button="Approve and lock payroll" /></>}
      </section>}

      {!run && <section><h2>PF and ESI due</h2>
        <div className="scroll"><table className="ledger cards">
          <thead><tr><th scope="col">Fund</th><th scope="col">From workers</th><th scope="col">From employer</th><th scope="col">Total due</th>{run && <><th scope="col">Deposited</th><th scope="col">Difference</th></>}</tr></thead>
          <tbody>{dues.map((d) => <tr key={d.kind}><th scope="row">{d.kind}</th><td data-label="From workers">{amount(d.worker)}</td><td data-label="From employer">{amount(d.employer)}</td><td className="main" data-label="Total due"><b>{amount(d.worker + d.employer)}</b></td>{run && <><td>{amount(d.deposited)}</td><td>{difference(d.worker + d.employer, d.deposited)}</td></>}</tr>)}</tbody>
        </table></div>
      </section>}

      {run && tab === 'funds' && <>
        <div className="funds">{dues.map((d) => { const due = d.worker + d.employer, left = Math.max(0, due - d.deposited); return <section key={d.kind} className="card">
          <h2>{d.kind === 'PF' ? 'Provident fund (PF)' : 'State insurance (ESI)'}</h2>
          <dl className="sum">
            <div><dt>Deducted from workers</dt><dd>{amount(d.worker)}</dd></div>
            <div><dt>Added by the company</dt><dd>{amount(d.employer)}</dd></div>
            <div className="line"><dt>Total due</dt><dd>{amount(due)}</dd></div>
            <div><dt>Deposited</dt><dd>{amount(d.deposited)}</dd></div>
          </dl>
          <p>{verdict(left, Math.max(0, d.deposited - due), d.deposited > 0, fundWords)}</p>
          {admin && <details className="choice"><summary>Record {d.kind} deposit</summary>
            <ActionForm action={recordDeposit.bind(null, month)} button={`Save ${d.kind} deposit`}>
              <input type="hidden" name="kind" value={d.kind} />
              <label>Amount<input name="amount" type="number" step="0.01" min="1" defaultValue={left ? (left / 100).toFixed(2) : ''} required /></label>
              <label>Challan number<input name="reference" required maxLength={120} /></label>
              <label>Deposited on<input name="paid_on" type="date" defaultValue={today()} max={today()} required /></label>
            </ActionForm></details>}
        </section>; })}</div>
        {deposits.length > 0 && <section><h2>Deposits made</h2>
          <div className="scroll"><table className="ledger deposits cards">
            <thead><tr><th scope="col">Fund</th><th scope="col">Amount</th><th scope="col">Challan number</th><th scope="col">Deposited on</th><th scope="col">Status</th></tr></thead>
            <tbody>{deposits.map((d) => <tr key={d.id} className={d.cancelled ? 'cancelled' : undefined}><th scope="row">{d.kind}</th><td className="main" data-label="Amount">{amount(d.amount)}</td><td data-label="Challan number">{d.reference}</td><td data-label="Deposited on">{dayName(d.paid_on)}</td><td className="full" data-label="Status">{status('deposit', d)}</td></tr>)}</tbody>
          </table></div></section>}
      </>}

      {run && tab === 'payments' && <>
        {admin && <section><h2>{unpaid.length ? `Pay ${unpaid.length} worker${unpaid.length === 1 ? '' : 's'}, ${rupees(owed)}` : 'Everyone is paid in full'}</h2>
          <details name="pay" className="choice"><summary>One transfer for everyone<small>One bank transfer or cash voucher that covers each worker&apos;s balance.</small></summary>
            <ActionForm action={payEveryone.bind(null, month)} button="Record payment for everyone">
              <label>Method<select name="method"><option>Bank transfer</option><option>Cash</option></select></label>
              <label>Reference or voucher number<input name="reference" required maxLength={120} /></label>
              {paidOn}
            </ActionForm></details>
          <details name="pay" className="choice"><summary>Separate payment for each worker<small>UPI, cheques or part payments, each with its own reference. Leave a reference blank to skip that worker.</small></summary>
            <ActionForm action={payEach.bind(null, month)} button="Record these payments" className="form wide">
              <div className="row"><label>Method<select name="method"><option>UPI</option><option>Cheque</option><option>Bank transfer</option><option>Cash</option></select></label>{paidOn}</div>
              {unpaid.length > 0 ? <ul className="each">{unpaid.map(payRow)}</ul> : <p>Nobody is waiting for payment.</p>}
              {settled.length > 0 && <details><summary>Already paid in full ({settled.length})</summary><ul className="each">{settled.map(payRow)}</ul></details>}
            </ActionForm></details>
        </section>}
        <section><h2>Payments made</h2>
          {!payments.length && <p>No payments recorded for this month.</p>}
          {groups.map((g) => <details key={g[0].id} className="group"><summary>{g.length} workers, {rupees(g.reduce((n, p) => n + p.amount, 0))}<span>{g[0].method}, {g[0].reference}, {dayName(g[0].paid_on)}</span></summary>{paymentTable(g)}</details>)}
          {single.length > 0 && paymentTable(single)}
        </section>
      </>}

      {run && tab === 'corrections' && <>
        <section><h2>Corrections made</h2>
          {corrections.length ? <>
        <div className="scroll"><table className="ledger corrections cards">
          <thead><tr><th scope="col">Worker</th><th scope="col">What changed</th><th scope="col">Gross</th><th scope="col">Net pay</th><th scope="col">Reason</th><th scope="col">By</th></tr></thead>
          <tbody>{corrections.map((c) => <tr key={c.id}><th scope="row">{c.after.name}</th>
            <td className="full" data-label="What changed">{dayName(c.change.day)}: {c.change.kind === 'pay' ? `pay from this date ${rupees(c.change.amount)}` : `${MARKS[c.change.mark]}${c.change.ot ? `, ${c.change.ot / 60} h overtime` : ''}`}</td>
            <td data-label="Gross">{amount(c.before.gross)} to {amount(c.after.gross)}</td><td data-label="Net pay">{amount(c.before.net)} to <b>{amount(c.after.net)}</b></td><td className="wrap" data-label="Reason">{c.reason}</td><td data-label="By">{c.by}<small>{onDay(c.at)}</small></td></tr>)}</tbody>
        </table></div>
          </> : <p>None. The figures are as approved.</p>}
        </section>
      {admin && <section><h2>Fix a mistake in this month</h2>
        <p>The approved record stays, and your correction is added beside it with your name and reason. The auditor sees both.</p>
          <details name="fix" className="choice"><summary>Correct attendance or overtime<small>Someone was marked wrongly on a day. Pay, PF and ESI are worked out again.</small></summary><ActionForm action={correctPay.bind(null, month, 'attendance')} button="Add attendance correction">
            {workerPick}
            <label>Date<input name="day" type="date" min={days[0]} max={days.at(-1)} defaultValue={days[0]} required /></label>
            <RecordedNow records={marks} />
            <label>Correct attendance<select name="mark">{Object.entries(MARKS).map(([m, label]) => <option key={m} value={m}>{label}</option>)}</select></label>
            <label>Correct overtime hours that day<input name="ot" type="number" min="0" max="12" step="0.5" defaultValue="0" required /></label>
            <label>Reason<input name="reason" required maxLength={120} /></label>
          </ActionForm></details>
          <details name="fix" className="choice"><summary>Correct a pay rate<small>The wrong gross pay was used for this month.</small></summary><ActionForm action={correctPay.bind(null, month, 'pay')} button="Add pay correction">
            {workerPick}
            <label>From<input name="day" type="date" min={days[0]} max={days.at(-1)} defaultValue={days[0]} required /></label>
            <RecordedNow records={pays} />
            <label>Correct gross pay per day or month<input name="amount" type="number" min="1" step="0.01" required /></label>
            <label>Reason<input name="reason" required maxLength={120} /></label>
            <p className="hint">This changes {monthName(month)} only. For later months, use Change pay on the Workers page.</p>
          </ActionForm></details>
          <p className="hint">Wrong payment or deposit? Use &quot;Entered by mistake?&quot; beside it in Payments or PF and ESI.</p>
        </section>}
      </>}
    </>
  );
}
