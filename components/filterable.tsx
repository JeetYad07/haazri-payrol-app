'use client';
import { useRef, type ReactNode } from 'react';
/** Hides table rows whose first cell does not contain the typed name or code. */
export function Filterable({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const filter = (typed: string) => ref.current!.querySelectorAll<HTMLTableRowElement>('tbody tr').forEach((row) => {
    row.hidden = !row.cells[0].textContent!.toLowerCase().includes(typed.trim().toLowerCase());
  });
  return <div ref={ref}><div className="table-head"><h2>{title}</h2>
    <input type="search" className="search" placeholder="Filter by worker or code" aria-label="Filter by worker or code" onInput={(e) => filter(e.currentTarget.value)} /></div>{children}</div>;
}
