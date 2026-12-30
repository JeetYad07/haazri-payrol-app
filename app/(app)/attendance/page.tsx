import { Muster } from '@/components/muster';
import { Icon } from '@/components/icon';
import { MonthNav } from '@/components/month-nav';
import { pickMonth, requireUser } from '@/lib/auth';
import { forCompany } from '@/lib/db';
import { monthName, today } from '@/lib/format';
import { correctedWorkers } from '@/lib/corrections';
import { loadLocked } from '@/lib/store';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export default async function Page({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  const month = pickMonth(user, (await searchParams).month);
  const { workers, locked } = await forCompany(user, async (db) => ({
    workers: await correctedWorkers(db, user.company_id, month), locked: !!(await loadLocked(db, user.company_id, month)),
  }));
  return (
    <>
      <p className="strip"><Icon name={locked ? 'lock' : 'calendar'} /><span>{locked ? `${monthName(month)} payroll is approved, so its attendance is locked.` : `${monthName(month)} is open. Attendance locks when payroll is approved.`}</span>
        <span className="code">Shift {user.settings.shiftHours} hours, weekly off {DAYS[user.settings.weeklyOff]}</span></p>
      <MonthNav user={user} month={month} path="/attendance" />
      <Muster key={month} month={month} today={today()} weeklyOff={user.settings.weeklyOff} editable={user.role === 'admin' && !locked} locked={locked}
        workers={workers.map(({ id, code, name, trade, joined_on, left_on, marks }) => ({ id, code, name, trade, joined_on, left_on, marks }))} />
    </>
  );
}
