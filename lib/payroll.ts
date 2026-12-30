// The payroll calculation. No database or UI here, so a CA's sample cases can be tested directly.
// All money is integer paise. All percentages are basis points (1200 = 12%).
export type Mark = 'P' | 'H' | 'A' | 'L' | 'O' | 'F';
export const MARKS: Record<Mark, string> = {
  P: 'Present', H: 'Half day', A: 'Absent', L: 'Paid leave', O: 'Weekly off', F: 'Holiday',
};

export type CompanySettings = { shiftHours: number; weeklyOff: number; otMultiplier: number };
export type Statutory = {
  pfBps: number; pfCeiling: number;
  esiEmployeeBps: number; esiEmployerBps: number; esiCeiling: number;
};
export type Settings = CompanySettings & Statutory;
export type Worker = {
  id: number; code: string; name: string; trade: string; pay_type: 'monthly' | 'daily';
  joined_on: string; left_on: string | null;
  rates: { from: string; amount: number }[];
  marks: Record<string, { mark: Mark; ot: number; was?: Mark }>;
};
export type Pay = {
  code: string; name: string; trade: string; payType: 'monthly' | 'daily'; rate: number;
  payableDays: number; otMinutes: number; earned: number; overtime: number; gross: number;
  pf: number; esi: number; net: number; employerPf: number; employerEsi: number;
};

export function daysOf(month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month.slice(0, 7)}-${String(i + 1).padStart(2, '0')}`);
}
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const employedOn = (w: { joined_on: string; left_on: string | null }, day: string) =>
  day >= w.joined_on && (!w.left_on || day <= w.left_on);

const nearestRupee = (paise: number) => Math.round(paise / 100) * 100;
// The small subtraction stops floating point error pushing an exact rupee up to the next one.
const nextRupee = (paise: number) => Math.max(0, Math.ceil(paise / 100 - 1e-9)) * 100;

export function calculate(w: Worker, month: string, s: Settings): { pay: Pay; missing: string[] } {
  const days = daysOf(month);
  const rates = [...w.rates].sort((a, b) => a.from.localeCompare(b.from));
  // Half-days and overtime are grouped by rate, so a mid-month raise pays each day at its own rate.
  const byRate = new Map<number, { halves: number; ot: number }>();
  const missing: string[] = [];
  let rate = 0;
  for (const day of days) {
    if (!employedOn(w, day)) continue;
    const current = rates.filter((r) => r.from <= day).at(-1);
    const entry = w.marks[day];
    if (!entry || !current) { missing.push(day); if (current) rate = current.amount; continue; }
    rate = current.amount;
    const halves = entry.mark === 'A' ? 0
      : entry.mark === 'H' ? 1
      : entry.mark === 'O' && w.pay_type === 'daily' ? 0 : 2;
    const sum = byRate.get(rate) ?? { halves: 0, ot: 0 };
    sum.halves += halves; sum.ot += entry.ot;
    byRate.set(rate, sum);
  }
  const perDay = w.pay_type === 'monthly' ? days.length : 1;
  let earned = 0, overtime = 0, halves = 0, otMinutes = 0;
  for (const [amount, sum] of byRate) {
    earned += Math.round((amount * sum.halves) / (2 * perDay));
    overtime += Math.round((amount * sum.ot * s.otMultiplier) / (perDay * s.shiftHours * 60));
    halves += sum.halves; otMinutes += sum.ot;
  }
  const gross = earned + overtime;
  const pf = nearestRupee((Math.min(earned, s.pfCeiling) * s.pfBps) / 10000);
  const inEsi = (w.pay_type === 'monthly' ? rate : rate * 26) <= s.esiCeiling;
  const esi = inEsi ? nextRupee((gross * s.esiEmployeeBps) / 10000) : 0;
  const employerEsi = inEsi ? nextRupee((gross * s.esiEmployerBps) / 10000) : 0;
  return {
    missing,
    pay: {
      code: w.code, name: w.name, trade: w.trade, payType: w.pay_type, rate,
      payableDays: halves / 2, otMinutes, earned, overtime, gross,
      pf, esi, net: gross - pf - esi, employerPf: pf, employerEsi,
    },
  };
}
