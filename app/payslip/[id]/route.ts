import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { canSee, currentUser } from '@/lib/auth';
import { forCompany } from '@/lib/db';
import { BRAND } from '@/lib/brand';
import { amount, monthName } from '@/lib/format';
import { loadLocked } from '@/lib/store';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.must_change) return new Response('Sign in first', { status: 401 });
  const { id } = await params;
  const found = /^\d{1,9}$/.test(id) && (await forCompany(user, async (db) => {
    const run = (await db.query('SELECT r.month FROM payroll_item i JOIN payroll_run r ON r.id = i.run_id WHERE i.company_id = $1 AND i.id = $2', [user.company_id, id])).rows[0];
    if (!run || !canSee(user, run.month.slice(0, 7))) return null;
    const data = await loadLocked(db, user.company_id, run.month.slice(0, 7));
    return { month: run.month as string, row: data!.rows.find((r) => r.itemId === Number(id))!, corrected: data!.corrections.some((c) => c.after.code === data!.rows.find((r) => r.itemId === Number(id))!.pay.code) };
  }));
  if (!found) return new Response('Payslip not found', { status: 404 });
  const { pay: p, original, paid } = found.row;

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Payslip ${p.code} ${monthName(found.month)}`);
  const page = pdf.addPage([595, 460]);
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(BRAND.slice(i, i + 2), 16) / 255);
  // The built-in PDF fonts only cover Latin characters.
  const safe = (t: string) => t.replace(/[^\x20-\x7e]/g, '?');
  const put = (t: string, x: number, y: number, o: { size?: number; strong?: boolean; white?: boolean; right?: boolean } = {}) => {
    const f = o.strong ? bold : font, size = o.size ?? 10.5, s = safe(t);
    page.drawText(s, { x: o.right ? x - f.widthOfTextAtSize(s, size) : x, y, size, font: f, color: o.white ? rgb(1, 1, 1) : rgb(0.1, 0.15, 0.25) });
  };
  page.drawRectangle({ x: 0, y: 385, width: 595, height: 75, color: rgb(r, g, b) });
  put(user.company_name, 40, 425, { size: 18, strong: true, white: true });
  put(user.place, 40, 405, { white: true });
  put(`Payslip, ${monthName(found.month)}`, 555, 425, { size: 12, strong: true, white: true, right: true });
  put(p.name, 40, 355, { size: 14, strong: true });
  put(`${p.code}, ${p.trade}`, 40, 338);
  put(`Paid days ${p.payableDays}    Overtime ${p.otMinutes / 60} hours    Rate Rs ${amount(p.rate)} per ${p.payType === 'daily' ? 'day' : 'month'}`, 40, 318);
  const table = (x: number, right: number, title: string, lines: [string, number][], total: [string, number]) => {
    put(title, x, 285, { strong: true });
    page.drawLine({ start: { x, y: 278 }, end: { x: right, y: 278 }, thickness: 1, color: rgb(r, g, b) });
    lines.forEach(([l, v], i) => { put(l, x, 260 - i * 18); put(amount(v), right, 260 - i * 18, { right: true }); });
    put(total[0], x, 215, { strong: true }); put(amount(total[1]), right, 215, { strong: true, right: true });
  };
  table(40, 280, 'Earnings (Rs)', [['Earned pay', p.earned], ['Overtime', p.overtime]], ['Gross pay', p.gross]);
  table(315, 555, 'Deductions (Rs)', [['Provident fund (PF)', p.pf], ['State insurance (ESI)', p.esi]], ['Total deductions', p.pf + p.esi]);
  put('Net pay', 40, 172, { size: 14, strong: true }); put(`Rs ${amount(p.net)}`, 280, 172, { size: 14, strong: true, right: true });
  put('Paid so far', 315, 172); put(`Rs ${amount(paid)}`, 555, 172, { right: true });
  put(`Employer also contributes: PF Rs ${amount(p.employerPf)}, ESI Rs ${amount(p.employerEsi)}. Not deducted from your pay.`, 40, 135, { size: 9.5 });
  if (found.corrected) put(`Corrected after approval. Net pay was first approved as Rs ${amount(original.net)}.`, 40, 115, { size: 9.5, strong: true });
  put('Demo payslip with fictional data.', 40, 40, { size: 9 });
  put('Generated with Haazri', 555, 40, { size: 9, right: true });
  return new Response(Buffer.from(await pdf.save()), { headers: {
    'content-type': 'application/pdf', 'cache-control': 'private, no-store',
    'content-disposition': `inline; filename="payslip-${found.month.slice(0, 7)}-${p.code.replace(/[^\w-]/g, '')}.pdf"` } });
}
