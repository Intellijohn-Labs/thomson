import { notFound } from 'next/navigation';
import { db } from '../../../../lib/db';
import { COMPANY } from '../../../../lib/company';
import { getCompany } from '../../../../lib/agency';
import { amountInWords, fmtDate, money, num } from '../../../../lib/format';
import { dotMatrixText, type PrintBill } from '../../../../lib/dotmatrix';
import AutoPrint from '../../AutoPrint';

export const dynamic = 'force-dynamic';

export default async function PrintPage({ params, searchParams }: {
  params: Promise<{ billNo: string; kind: string }>; searchParams: Promise<{ auto?: string; sale?: string }>;
}) {
  const { billNo, kind } = await params;
  const { auto, sale } = await searchParams;
  const cash = sale === 'cash'; // cash bills live in their own table
  const inc = { customer: true, items: { orderBy: { id: 'asc' as const } }, branches: { orderBy: { id: 'asc' as const } } };
  const b = cash
    ? await db.cashBill.findUnique({ where: { billNo: Number(billNo) }, include: inc })
    : await db.bill.findUnique({ where: { billNo: Number(billNo) }, include: inc });
  const voucherType = cash ? 'CASH SALES' : COMPANY.voucherType;
  const co = await getCompany();
  if (!b || (kind !== 'a5' && kind !== 'dot')) notFound();
  const items = b.items.filter(i => i.qty > 0);
  const branches = b.branches.filter(x => x.qty > 0);

  if (kind === 'dot') {
    const pb: PrintBill = { ...b, items, branches, voucherType, company: co };
    return (
      <div className="dm-page">
        <style>{`
          body{background:#fff}
          .dm-page{padding:8px}
          .dm-page pre{font-family:"Courier New",Courier,monospace;font-size:12px;line-height:1.25;margin:0;color:#000}
          @page{size:9.5in 5.5in;margin:.25in}
          @media print{.noprint{display:none!important}.dm-page{padding:0}}
        `}</style>
        <div className="noprint mb-2 text-xs text-slate-600">Dot-matrix preview — Ctrl+P to print. Esc closes.</div>
        <pre>{dotMatrixText(pb)}</pre>
        <AutoPrint auto={auto === '1'} />
      </div>
    );
  }

  return (
    <div className="a5-wrap">
      <style>{`
        body{background:#e5e7eb}
        .a5-wrap{padding:12px}
        .a5{width:148mm;min-height:210mm;margin:0 auto;background:#fff;padding:8mm;color:#000;font-size:11px;box-shadow:0 1px 6px rgba(0,0,0,.2)}
        .a5 h1{font-size:16px;text-align:center;font-weight:800;margin:0}
        .a5 .sub{text-align:center;font-size:10px;margin-bottom:4px}
        .a5 table{width:100%;border-collapse:collapse}
        .a5 th,.a5 td{border:1px solid #000;padding:3px 5px}
        .a5 th{background:#f0f0f0;font-size:10px;text-transform:uppercase}
        .a5 .r{text-align:right}
        .a5 .meta{display:flex;justify-content:space-between;border:1px solid #000;border-bottom:0;padding:4px 6px}
        .a5 .party{border:1px solid #000;padding:4px 6px;border-bottom:0}
        .a5 .tot td{font-weight:700}
        .a5 .sign{display:flex;justify-content:space-between;margin-top:28px}
        @page{size:A5 portrait;margin:0}
        @media print{body{background:#fff}.a5-wrap{padding:0}.a5{box-shadow:none;width:148mm;min-height:210mm}.noprint{display:none!important}}
      `}</style>
      <div className="noprint mx-auto mb-2 flex max-w-[148mm] items-center gap-2">
        <span className="text-xs text-slate-600">A5 invoice preview — use browser print (Ctrl+P), paper size A5.</span>
      </div>
      <div className="a5">
        <h1>{co.name}</h1>
        <div className="sub">{co.outlet && `${co.outlet} · `}{co.address}{co.gstin && ` · GSTIN: ${co.gstin}`}{co.phone && ` · Ph: ${co.phone}`}</div>
        <div className="sub" style={{ fontWeight: 700, letterSpacing: 1 }}>{voucherType} INVOICE</div>
        <div className="meta"><span><b>Bill No:</b> {b.billNo}</span><span><b>Date:</b> {fmtDate(b.date)}</span></div>
        <div className="party">
          <b>{b.customer.name}</b><br />{[b.customer.address, b.customer.place].filter(Boolean).join(', ')}
          {b.customer.gstin && <><br />GSTIN: {b.customer.gstin}</>}
        </div>
        <table>
          <thead><tr><th>#</th><th>Particulars</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount</th></tr></thead>
          <tbody>
            {items.map((i, k) => (
              <tr key={i.id}><td>{k + 1}</td><td>{i.name}</td><td className="r">{num(i.qty)}</td><td className="r">{money(i.rate)}</td><td className="r">{money(i.amount)}</td></tr>
            ))}
            <tr className="tot"><td colSpan={2} className="r">Total</td><td className="r">{num(b.totalQty)}</td><td /><td className="r">{money(b.totalAmount)}</td></tr>
            {b.tcs > 0 && <tr><td colSpan={4} className="r">TCS @ {b.tcsRate}%</td><td className="r">{money(b.tcs)}</td></tr>}
            <tr className="tot"><td colSpan={4} className="r">GRAND TOTAL</td><td className="r">{money(b.grandTotal)}</td></tr>
          </tbody>
        </table>
        <div style={{ margin: '6px 0' }}><b>Amount in words:</b> {amountInWords(b.grandTotal)}</div>
        {branches.length > 0 && (
          <table>
            <thead><tr><th>Code</th><th>Branch</th><th>Place</th><th className="r">Qty</th></tr></thead>
            <tbody>{branches.map(x => <tr key={x.id}><td>{x.code}</td><td>{x.name}</td><td>{x.place}</td><td className="r">{num(x.qty)}</td></tr>)}</tbody>
          </table>
        )}
        {b.remarks && <div style={{ marginTop: 6 }}><b>Remarks:</b> {b.remarks}</div>}
        <div className="sign"><span>Receiver&apos;s Signature</span><span>For {co.short}</span></div>
      </div>
      <AutoPrint auto={auto === '1'} />
    </div>
  );
}
