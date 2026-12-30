import Link from 'next/link';
import { canSee, type User } from '@/lib/auth';
import { monthName, shiftMonth, thisMonth } from '@/lib/format';
export function MonthNav({ user, month, path }: { user: User; month: string; path: string }) {
  const before = shiftMonth(month, -1), after = shiftMonth(month, 1);
  return (
    <div className="month">
      <h1>{monthName(month)}</h1>
      {canSee(user, before) && <Link href={`${path}?month=${before}`} aria-label={`Previous month, ${monthName(before)}`}>‹</Link>}
      {canSee(user, after) && after <= thisMonth() && <Link href={`${path}?month=${after}`} aria-label={`Next month, ${monthName(after)}`}>›</Link>}
    </div>
  );
}
