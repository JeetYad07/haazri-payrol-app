import { monthName, rupees } from '@/lib/format';
import type { Rate } from '@/lib/rates';
export function RateTable({ rates }: { rates: Rate[] }) {
  return <div className="scroll"><table className="ledger rates cards">
    <thead><tr><th scope="col">From</th><th scope="col">PF, each side</th><th scope="col">PF ceiling</th><th scope="col">ESI worker</th><th scope="col">ESI employer</th><th scope="col">ESI ceiling</th></tr></thead>
    <tbody>{rates.map((r) => <tr key={r.from}><th scope="row">{monthName(r.from)}</th><td data-label="PF, each side">{r.pfBps / 100}%</td><td data-label="PF ceiling">{rupees(r.pfCeiling)}</td><td data-label="ESI worker">{r.esiEmployeeBps / 100}%</td><td data-label="ESI employer">{r.esiEmployerBps / 100}%</td><td data-label="ESI ceiling">{rupees(r.esiCeiling)}</td></tr>)}</tbody>
  </table></div>;
}
