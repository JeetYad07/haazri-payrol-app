'use client';
import { useActionState, type ReactNode } from 'react';
import type { Result } from '@/app/actions';

export function ActionForm({ action, button, children, className = 'form' }: {
  action: (previous: Result, form: FormData) => Promise<Result>; button: string; children?: ReactNode; className?: string;
}) {
  const [result, run, busy] = useActionState(action, null);
  return (
    <form action={run} className={className}>
      {children}
      <div className="form-end">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : button}</button>
        {result && <p role="status" className={result.ok ? 'good' : 'bad'}>{result.message}</p>}
      </div>
    </form>
  );
}
