'use client';
import { useEffect, useState, useTransition } from 'react';
import { saveAttendance, type Result } from '@/app/actions';
import { Stat } from './stat';
import { daysOf, employedOn, MARKS, weekday, type Mark, type Worker } from '@/lib/payroll';

type Person = Pick<Worker, 'id' | 'code' | 'name' | 'trade' | 'joined_on' | 'left_on' | 'marks'>;
type Entry = { mark: Mark; ot: number; was?: Mark };
const KEYS = Object.keys(MARKS) as Mark[];
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const SHOW = { all: 'All', blank: 'Unmarked', P: 'Present', other: 'Half day, leave, absent' };
const key = (id: number, day: string) => `${id}|${day}`;
const long = (day: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

export function Muster({ month, today, weeklyOff, editable, locked, workers }: {
  month: string; today: string; weeklyOff: number; editable: boolean; locked: boolean; workers: Person[];
}) {
  const days = daysOf(month);
  const [edits, setEdits] = useState<Record<string, Entry | null>>({});
  const [brush, setBrush] = useState<Mark | null>('P');
  const [view, setView] = useState<'month' | 'day'>(editable && month === today.slice(0, 7) ? 'day' : 'month');
  const [day, setDay] = useState(() => days.filter((d) => d <= today).at(-1) ?? days[0]);
  const [show, setShow] = useState<keyof typeof SHOW>('all');
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<Result>(null);
  const [busy, start] = useTransition();
  useEffect(() => { if (matchMedia('(max-width: 720px)').matches) setView('day'); }, []);

  const count = Object.keys(edits).length;
  useEffect(() => {
    if (!count) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [count]);

  const get = (w: Person, d: string): Entry | undefined => {
    const k = key(w.id, d);
    return (k in edits ? edits[k] : w.marks[d]) ?? undefined;
  };
  const open = (w: Person, d: string) => editable && d <= today && employedOn(w, d);
  const set = (w: Person, d: string, entry: Entry | null) => {
    setResult(null);
    setEdits((e) => {
      const next = { ...e }, saved = w.marks[d];
      if (saved?.mark === entry?.mark && (saved?.ot ?? 0) === (entry?.ot ?? 0)) delete next[key(w.id, d)];
      else next[key(w.id, d)] = entry;
      return next;
    });
  };
  const put = (w: Person, d: string, mark: Mark | null) =>
    set(w, d, mark ? { mark, ot: mark === 'A' || mark === 'L' ? 0 : get(w, d)?.ot ?? 0 } : null);
  const fill = (d: string) => workers.forEach((w) => {
    if (open(w, d) && !get(w, d)) put(w, d, weekday(d) === weeklyOff ? 'O' : 'P');
  });
  const save = () => start(async () => {
    const r = await saveAttendance(month, Object.entries(edits).map(([k, e]) => {
      const [id, d] = k.split('|');
      return { employee: Number(id), day: d, mark: e?.mark ?? null, ot: e?.ot ?? 0 };
    }));
    setResult(r);
    if (r?.ok) setEdits({});
  });
  const blanks = workers.reduce((n, w) => n + days.filter((d) => d <= today && employedOn(w, d) && !get(w, d)).length, 0);

  const here = workers.filter((w) => employedOn(w, day));
  const tally = (f: (e: Entry | undefined) => boolean) => here.filter((w) => f(get(w, day))).length;
  const other = (e?: Entry) => !!e && 'HLA'.includes(e.mark);
  const fits = { all: () => true, blank: (e?: Entry) => !e, P: (e?: Entry) => e?.mark === 'P', other };
  const extra = here.map((w) => get(w, day)?.ot ?? 0).filter(Boolean);
  const listed = here.filter((w) => fits[show](get(w, day)) && `${w.name} ${w.code}`.toLowerCase().includes(search.trim().toLowerCase()));
  const shift = (w: Person, by: number) => { const e = get(w, day); if (e) set(w, day, { ...e, ot: Math.min(720, Math.max(0, e.ot + by)) }); };

  if (!workers.length) return <p>No workers in this month yet. Add them on the Workers page.</p>;
  return (
    <>
      <div className="bar">
        <div className="segment" role="group" aria-label="View">
          <button aria-pressed={view === 'day'} onClick={() => setView('day')}>One day</button>
          <button aria-pressed={view === 'month'} onClick={() => setView('month')}>Whole month</button>
        </div>
        <p>{locked ? 'Approved and locked' : blanks ? `${blanks} entries still blank` : 'No blanks up to today'}</p>
      </div>

      {view === 'month' ? (
        <>
          <div className="marks" role="group" aria-label={editable ? 'Mark to place' : 'Key'}>
            {KEYS.map((m) => editable
              ? <button key={m} aria-pressed={brush === m} onClick={() => setBrush(m)}><b className={`m-${m}`}>{m}</b>{MARKS[m]}</button>
              : <span key={m}><b className={`m-${m}`}>{m}</b>{MARKS[m]}</span>)}
            {editable && <button aria-pressed={brush === null} onClick={() => setBrush(null)}>Clear</button>}
          </div>
          {editable && <p className="hint">Choose a mark, then click the days. Click a date to fill its blanks: present, or weekly off on the off day.</p>}
          <div className="scroll">
            <table className="muster">
              <thead><tr><th scope="col">Worker</th>
                {days.map((d) => <th key={d} scope="col" className={weekday(d) === weeklyOff ? 'off' : undefined}>
                  <button disabled={!editable || d > today} onClick={() => fill(d)} aria-label={`Fill blanks on ${long(d)}`}><small>{LETTERS[weekday(d)]}</small>{Number(d.slice(8))}</button></th>)}
              </tr></thead>
              <tbody>{workers.map((w) => (
                <tr key={w.id}><th scope="row">{w.name}<small>{w.code} · {w.trade}</small></th>
                  {days.map((d) => {
                    const e = get(w, d);
                    return <td key={d} className={weekday(d) === weeklyOff ? 'off' : undefined}>
                      <button disabled={!open(w, d)} className={`${e ? `m-${e.mark}` : ''} ${key(w.id, d) in edits ? 'edited' : ''} ${e?.was ? 'fixed' : ''}`} title={e?.was ? `Corrected after approval. Was ${MARKS[e.was]}` : undefined} onClick={() => put(w, d, brush)}
                        aria-label={`${w.name}, ${long(d)}: ${e ? MARKS[e.mark] : 'not marked'}${e?.ot ? `, ${e.ot / 60} hours overtime` : ''}${e?.was ? `, corrected, was ${MARKS[e.was]}` : ''}`}>
                        {e?.mark ?? ''}{!!e?.ot && <sup>{e.ot / 60}</sup>}</button></td>;
                  })}</tr>))}
              </tbody>
            </table>
          </div>
          <p className="hint">Small numbers are overtime hours. {editable && 'Enter overtime in the One day view.'}{workers.some((w) => Object.values(w.marks).some((e) => e.was)) && 'Dashed boxes were corrected after approval.'}</p>
        </>
      ) : (
        <>
          <div className="day-head">
            <h2>{long(day)}</h2>
            <button aria-label="Previous day" disabled={day === days[0]} onClick={() => setDay(days[days.indexOf(day) - 1])}>‹</button>
            <button aria-label="Next day" disabled={day === days.at(-1) || day >= today} onClick={() => setDay(days[days.indexOf(day) + 1])}>›</button>
            {editable && <button className="fill" onClick={() => fill(day)}>{weekday(day) === weeklyOff ? 'Mark the rest weekly off' : 'Mark the rest present'}</button>}
          </div>
          <dl className="totals day-totals">
            <Stat label="Marked" icon="calendar" value={<>{tally((e) => !!e)} / {here.length}</>}>{tally((e) => !e) ? <span className="wait">{tally((e) => !e)} still blank</span> : <span className="good">All marked</span>}</Stat>
            <Stat label="Present" icon="check" value={tally((e) => e?.mark === 'P')}>Full shift</Stat>
            <Stat label="Half day, leave, absent" icon="clock" value={tally(other)}>{tally((e) => e?.mark === 'H')} half day, {tally((e) => e?.mark === 'L')} leave, {tally((e) => e?.mark === 'A')} absent</Stat>
            <Stat label="Overtime" icon="clock" value={`${extra.reduce((n, x) => n + x, 0) / 60} h`}>{extra.length} worker{extra.length === 1 ? '' : 's'}</Stat>
          </dl>
          <div className="filters">
            <div role="group" aria-label="Show">{(Object.keys(SHOW) as (keyof typeof SHOW)[]).map((k) => <button key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{SHOW[k]} ({tally(fits[k])})</button>)}</div>
            <input type="search" className="search" placeholder="Filter by worker or code" aria-label="Filter by worker or code" value={search} onChange={(x) => setSearch(x.target.value)} />
          </div>
          <p className="key">{KEYS.map((m) => <span key={m}><b className={`m-${m}`}>{m}</b> {MARKS[m]}</span>)}</p>
          <div className="day">
            <div className="day-cols" aria-hidden="true"><span>Worker</span><span>Attendance</span><span>Overtime hours</span><span>Summary</span></div>
            <ul>{listed.map((w) => {
              const e = get(w, day), fixed = !open(w, day), noOt = fixed || !e || e.mark === 'A' || e.mark === 'L';
              return <li key={w.id}><div>{w.name}<small>{w.code} · {w.trade}</small></div>
                <div className="picks" role="group" aria-label={`Attendance for ${w.name}`}>
                  {KEYS.map((m) => <button key={m} title={MARKS[m]} aria-label={MARKS[m]} disabled={fixed} aria-pressed={e?.mark === m} className={`m-${m}`} onClick={() => put(w, day, m)}>{m}</button>)}
                </div>
                <div className="step"><span>Overtime hours</span>
                  <button aria-label={`Less overtime for ${w.name}`} disabled={noOt || !e?.ot} onClick={() => shift(w, -30)}>−</button>
                  <input type="number" aria-label={`Overtime hours for ${w.name}`} min={0} max={12} step={0.5} disabled={noOt} value={(e?.ot ?? 0) / 60}
                    onChange={(x) => e && set(w, day, { ...e, ot: Math.round(Math.min(12, Math.max(0, Number(x.target.value) || 0)) * 60) })} />
                  <button aria-label={`More overtime for ${w.name}`} disabled={noOt || (e?.ot ?? 0) >= 720} onClick={() => shift(w, 30)}>+</button></div>
                <span className={`tag ${e ? `m-${e.mark}` : ''}`}>{e ? MARKS[e.mark] : 'Not marked'}{!!e?.ot && ` +${e.ot / 60} h`}</span></li>;
            })}</ul>
            {!listed.length && <p>No workers match this filter.</p>}
          </div>
        </>
      )}
      {editable && (count > 0 || result) && (
        <div className="savebar">
          {count > 0 && <><button className="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save attendance'}</button><button onClick={() => setEdits({})} disabled={busy}>Undo changes</button><span>{count} unsaved</span></>}
          {result && <p role="status" className={result.ok ? 'good' : 'bad'}>{result.message}</p>}
        </div>
      )}
    </>
  );
}
