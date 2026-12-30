import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
export default async function Page() { redirect((await requireUser()).role === 'admin' ? '/attendance' : '/payroll'); }
