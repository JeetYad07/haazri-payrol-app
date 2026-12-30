'use client';
import { useId, useRef, type ReactNode } from 'react';
/** A button that opens its contents in a pop-up. Escape, Close or a click outside shuts it. */
export function Dialog({ button, title, primary, children }: { button: string; title: string; primary?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  return <>
    <button type="button" className={primary ? 'primary' : undefined} onClick={() => box.current?.showModal()}>{button}</button>
    <dialog ref={box} aria-labelledby={id} onClick={(e) => { if (e.target === box.current) box.current.close(); }}>
      <div className="dialog">
        <div className="dialog-head"><h2 id={id}>{title}</h2><button type="button" onClick={() => box.current?.close()}>Close</button></div>
        {children}
      </div>
    </dialog>
  </>;
}
