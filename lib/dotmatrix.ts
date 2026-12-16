import { COMPANY } from './company';
import { amountInWords, fmtDate } from './format';

export type PrintBill = {
  billNo: number; date: Date | string; remarks: string;
  totalQty: number; totalAmount: number; tcs: number; tcsRate: number; grandTotal: number;
  customer: { name: string; address: string; place: string; gstin: string };
  items: { name: string; qty: number; rate: number; amount: number }[];
  branches: { code: string; name: string; place: string; qty: number }[];
  voucherType?: string; // e.g. CASH SALES (default: the credit sales title)
  company?: { name: string; short: string; outlet?: string; address: string; gstin: string; phone: string }; // agency details (default: lib/company.ts)
};

const W = 80;
const pad = (s: string, n: number) => s.slice(0, n).padEnd(n);
const rpad = (s: string, n: number) => s.slice(0, n).padStart(n);
const center = (s: string) => ' '.repeat(Math.max(0, Math.floor((W - s.length) / 2))) + s;
const f2 = (n: number) => n.toFixed(2);

/** Plain-text 80-column layout for dot-matrix printers (draft mode, monospace). */
export function dotMatrixText(b: PrintBill): string {
  const L: string[] = [];
  const line = '-'.repeat(W);
  const co = b.company ?? COMPANY;
  L.push(center(co.name));
  L.push(center(b.voucherType ?? COMPANY.voucherType));
  L.push(line);
  L.push(pad(`Bill No : ${b.billNo}`, 40) + rpad(`Date : ${fmtDate(b.date)}`, 40));
  L.push(`Customer: ${b.customer.name}`);
  L.push(`          ${[b.customer.address, b.customer.place].filter(Boolean).join(', ')}`);
  if (b.customer.gstin) L.push(`GSTIN   : ${b.customer.gstin}`);
  L.push(line);
  L.push(pad('PARTICULARS', 34) + rpad('QTY', 8) + rpad('RATE', 16) + rpad('AMOUNT', 22));
  L.push(line);
  for (const i of b.items.filter(i => i.qty > 0))
    L.push(pad(i.name, 34) + rpad(String(i.qty), 8) + rpad(f2(i.rate), 16) + rpad(f2(i.amount), 22));
  L.push(line);
  L.push(pad('Total Quantity', 34) + rpad(String(b.totalQty), 8) + rpad(f2(b.totalAmount), 38));
  if (b.tcs) L.push(rpad(`TCS @ ${b.tcsRate}%`, 42) + rpad(f2(b.tcs), 38));
  L.push(rpad('GRAND TOTAL', 42) + rpad(f2(b.grandTotal), 38));
  L.push(line);
  L.push('Branches:');
  const cells = b.branches.filter(x => x.qty > 0).map(x => pad(`${x.code} ${x.name}`, 26) + rpad(String(x.qty), 5));
  for (let i = 0; i < cells.length; i += 2) L.push('  ' + cells[i] + '   ' + (cells[i + 1] ?? ''));
  L.push(line);
  L.push(amountInWords(b.grandTotal));
  if (b.remarks) L.push(`Remarks: ${b.remarks}`);
  L.push('');
  L.push(rpad('For ' + co.short, W));
  L.push('', '');
  return L.join('\n');
}
