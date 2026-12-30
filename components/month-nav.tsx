import Link from 'next/link';
import { canSee, type User } from '@/lib/auth';
import { monthName, shiftMonth, thisMonth } from '@/lib/format';
export function MonthNav({ user, month, path, tab }: { user: User; month: string; path: string; tab?: string }) {
  const before = shiftMonth(month, -1), after = shiftMonth(month, 1);
  const to = (m: string) => `${path}?month=${m}${tab ? `&tab=${tab}` : ''}`;
  return (
    <div className="month">
      <h1>{monthName(month)}</h1>
      {canSee(user, before) && <Link href={to(before)} aria-label={`Previous month, ${monthName(before)}`}>‹</Link>}
      {canSee(user, after) && after <= thisMonth() && <Link href={to(after)} aria-label={`Next month, ${monthName(after)}`}>›</Link>}
    </div>
  );
}
