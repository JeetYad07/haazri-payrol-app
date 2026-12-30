import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/source-code-pro';
import './globals.css';
export const metadata: Metadata = { title: 'Haazri', description: 'Attendance and payroll for small companies' };
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
