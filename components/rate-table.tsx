import { monthName, rupees } from '@/lib/format';
import type { Rate } from '@/lib/rates';
export function RateTable({ rates }: { rates: Rate[] }) {
  return <div className="scroll"><table className="ledger rates">
    <thead><tr><th scope="col">From</th><th scope="col">PF, each side</th><th scope="col">PF ceiling</th><th scope="col">ESI worker</th><th scope="col">ESI employer</th><th scope="col">ESI ceiling</th></tr></thead>
    <tbody>{rates.map((r) => <tr key={r.from}><th scope="row">{monthName(r.from)}</th><td>{r.pfBps / 100}%</td><td>{rupees(r.pfCeiling)}</td><td>{r.esiEmployeeBps / 100}%</td><td>{r.esiEmployerBps / 100}%</td><td>{rupees(r.esiCeiling)}</td></tr>)}</tbody>
  </table></div>;
}
