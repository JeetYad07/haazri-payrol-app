'use client';
import { useEffect, useRef, useState } from 'react';

/** Shows what is on record for the worker and date picked in the form around it. */
export function RecordedNow({ records }: { records: Record<string, Record<string, string>> }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [now, setNow] = useState('');
  useEffect(() => {
    const form = ref.current!.closest('form')!;
    const read = () => {
      const f = new FormData(form);
      setNow(records[String(f.get('item'))]?.[String(f.get('day'))] ?? 'Not employed on this date');
    };
    // A form clears its fields just after the reset event, so wait for that.
    const later = () => setTimeout(read);
    read();
    form.addEventListener('input', read);
    form.addEventListener('reset', later);
    return () => { form.removeEventListener('input', read); form.removeEventListener('reset', later); };
  }, [records]);
  return <p ref={ref} className="now" aria-live="polite">On record now: <b>{now}</b></p>;
}
