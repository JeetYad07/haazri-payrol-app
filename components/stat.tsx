import type { ReactNode } from 'react';
import { Icon } from './icon';
/** One figure in the summary strip at the top of a page. */
export function Stat({ label, value, icon, children }: { label: string; value: ReactNode; icon: Parameters<typeof Icon>[0]['name']; children?: ReactNode }) {
  return <div><dt>{label}<Icon name={icon} /></dt><dd>{value}</dd>{children && <dd>{children}</dd>}</div>;
}
