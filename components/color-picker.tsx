'use client';
import { useEffect, useRef, useState } from 'react';
import { COLORS } from '@/lib/colors';
/** Colour swatches. With preview, the page takes the picked colour straight away; it is kept only once the form is saved. */
export function ColorPicker({ value, preview }: { value: string; preview?: boolean }) {
  const [picked, setPicked] = useState(value);
  const box = useRef<HTMLFieldSetElement>(null);
  // The form resets after every save, also a refused one, so the preview goes back with it.
  useEffect(() => {
    const form = box.current?.form, back = () => setPicked(value);
    form?.addEventListener('reset', back);
    return () => form?.removeEventListener('reset', back);
  }, [value]);
  const colors = COLORS.some(([v]) => v === value) ? COLORS : [[value, 'Current colour'], ...COLORS];
  return <fieldset ref={box} className="swatches"><legend>Company colour</legend>
    {preview && picked !== value && <style>{`body > div { --cloth: ${picked} !important; }`}</style>}
    {colors.map(([v, n]) => <label key={v}><input type="radio" name="color" value={v} defaultChecked={v === value} onChange={() => setPicked(v)} /><span style={{ background: v }} />{n}</label>)}
  </fieldset>;
}
