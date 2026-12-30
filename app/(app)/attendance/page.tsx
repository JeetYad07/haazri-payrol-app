import { Muster } from '@/components/muster';
import { MonthNav } from '@/components/month-nav';
import { pickMonth, requireUser } from '@/lib/auth';
import { forCompany } from '@/lib/db';
import { today } from '@/lib/format';
import { correctedWorkers } from '@/lib/corrections';
import { loadLocked } from '@/lib/store';

export default async function Page({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  const month = pickMonth(user, (await searchParams).month);
  const { workers, locked } = await forCompany(user, async (db) => ({
    workers: await correctedWorkers(db, user.company_id, month), locked: !!(await loadLocked(db, user.company_id, month)),
  }));
  return (
    <>
      <MonthNav user={user} month={month} path="/attendance" />
      <Muster key={month} month={month} today={today()} weeklyOff={user.settings.weeklyOff} editable={user.role === 'admin' && !locked} locked={locked}
        workers={workers.map(({ id, code, name, trade, joined_on, left_on, marks }) => ({ id, code, name, trade, joined_on, left_on, marks }))} />
    </>
  );
}
