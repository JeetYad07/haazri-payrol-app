import { expect, test } from 'vitest';
import { calculate, daysOf, type Mark, type Settings, type Worker } from '../lib/payroll.ts';
import { COMPANY_DEFAULTS } from '../lib/store.ts';

const DEFAULTS: Settings = { ...COMPANY_DEFAULTS, pfBps: 1200, pfCeiling: 1500000, esiEmployeeBps: 75, esiEmployerBps: 325, esiCeiling: 2100000 };

const worker = (over: Partial<Worker> = {}, mark: Mark = 'P', month = '2026-11'): Worker => ({
  id: 1, code: 'W1', name: 'Test', trade: 'Helper', pay_type: 'monthly', joined_on: '2026-01-01', left_on: null,
  rates: [{ from: '2026-01-01', amount: 1800000 }], marks: Object.fromEntries(daysOf(month).map((d) => [d, { mark, ot: 0 }])), ...over });
const run = (w: Worker, s = DEFAULTS, m = '2026-11') => calculate(w, m, s).pay;

test('the example in the spec: 18,000 gross takes home 16,065', () => {
  expect(run(worker())).toMatchObject({ gross: 1800000, pf: 180000, esi: 13500, net: 1606500 });
});
test('absent and half days reduce monthly pay', () => {
  const w = worker(); w.marks['2026-11-02'].mark = 'A'; w.marks['2026-11-03'].mark = 'H';
  expect(run(w)).toMatchObject({ payableDays: 28.5, earned: 1710000 });
});
test('daily workers are not paid for weekly offs', () => {
  const w = worker({ pay_type: 'daily', rates: [{ from: '2026-01-01', amount: 60000 }] }); w.marks['2026-11-01'].mark = 'O';
  expect(run(w)).toMatchObject({ payableDays: 29, earned: 1740000 });
});
test('overtime uses the shift hours and multiplier', () => {
  const w = worker({ pay_type: 'daily', rates: [{ from: '2026-01-01', amount: 80000 }] }); w.marks['2026-11-02'].ot = 90;
  expect(run(w).overtime).toBe(30000);
});
test('a mid-month raise pays each day at its own rate', () => {
  expect(run(worker({ rates: [{ from: '2026-01-01', amount: 1500000 }, { from: '2026-11-16', amount: 1800000 }] })).earned).toBe(1650000);
});
test('a mid-month joiner is paid from the joining date, with no earlier blanks', () => {
  const w = worker({ joined_on: '2026-11-16', rates: [{ from: '2026-11-16', amount: 1800000 }] }); w.marks = Object.fromEntries(Object.entries(w.marks).filter(([d]) => d >= '2026-11-16'));
  expect(calculate(w, '2026-11', DEFAULTS)).toMatchObject({ missing: [], pay: { earned: 900000 } });
});
test('no attendance means no pay and no deductions', () => {
  expect(run(worker({}, 'A'))).toMatchObject({ gross: 0, pf: 0, esi: 0, net: 0 });
});
test('blank days are reported', () => {
  const w = worker(); delete w.marks['2026-11-09'];
  expect(calculate(w, '2026-11', DEFAULTS).missing).toEqual(['2026-11-09']);
});
test('ESI applies at its ceiling and stops above it; PF is capped', () => {
  const at = (amount: number) => run(worker({ rates: [{ from: '2026-01-01', amount }] }));
  expect(at(2100000).esi).toBe(15800); expect(at(2100001).esi).toBe(0); expect(at(5000000).pf).toBe(180000);
});
test('an exact rupee of ESI is not rounded up', () => {
  expect(run(worker({ rates: [{ from: '2026-01-01', amount: 2000000 }] })).esi).toBe(15000);
});
