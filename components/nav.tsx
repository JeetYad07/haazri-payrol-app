'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export function Nav({ admin }: { admin: boolean }) {
  const path = usePathname();
  const links = [['/attendance', 'Attendance'], ['/payroll', 'Payroll'], ...(admin ? [['/employees', 'Workers'], ['/settings', 'Settings']] : [])];
  return <nav aria-label="Main">{links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}</nav>;
}
