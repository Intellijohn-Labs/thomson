import { notFound } from 'next/navigation';
import { buildReport } from '../../../lib/reports';
import { getCompany } from '../../../lib/agency';
import AutoPrint from '../../print/AutoPrint';

export const dynamic = 'force-dynamic';

/** A4 print of a report (opens in a new tab and prints). */
export default async function ReportPrint({ searchParams }: { searchParams: Promise<{ slug?: string; from?: string; to?: string; type?: string }> }) {
  const sp = await searchParams;
  const [t, co] = await Promise.all([buildReport(sp.slug ?? '', { from: sp.from, to: sp.to, type: sp.type }), getCompany()]);
  if (!t) notFound();
  return (
    <div className="rp-wrap">
      <style>{`
        body{background:#e5e7eb}
        .rp-wrap{padding:12px}
        .rp{width:210mm;min-height:297mm;margin:0 auto;background:#fff;padding:12mm;color:#000;font-size:11px;box-shadow:0 1px 6px rgba(0,0,0,.2)}
        .rp h1{font-size:15px;text-align:center;font-weight:800;margin:0}
        .rp .sub{text-align:center;font-size:10px;margin-bottom:2px}
        .rp h2{font-size:13px;text-align:center;font-weight:700;margin:8px 0 0}
        .rp table{width:100%;border-collapse:collapse;margin-top:8px}
        .rp th,.rp td{border:1px solid #000;padding:2px 5px}
        .rp th{background:#f0f0f0;font-size:10px;text-transform:uppercase;text-align:left}
        .rp .r{text-align:right}.rp tr.b td{font-weight:700;background:#fafafa}
        @page{size:A4 portrait;margin:0}
        @media print{body{background:#fff}.rp-wrap{padding:0}.rp{box-shadow:none;width:auto;min-height:0;padding:12mm}.noprint{display:none!important}}
      `}</style>
      <div className="noprint mx-auto mb-2 max-w-[210mm] text-xs text-slate-600">A4 report preview. Use browser print (Ctrl+P), paper size A4. Esc closes.</div>
      <div className="rp">
        <h1>{co.name}</h1>
        <div className="sub">{co.outlet && `${co.outlet} · `}{co.address}{co.gstin && ` · GSTIN: ${co.gstin}`}{co.phone && ` · Ph: ${co.phone}`}</div>
        <h2>{t.title}</h2>
        <div className="sub">{t.subtitle}</div>
        <table>
          <thead><tr>{t.columns.map(c => <th key={c.key} className={c.right ? 'r' : ''}>{c.label}</th>)}</tr></thead>
          <tbody>{t.rows.map((r, i) => <tr key={i} className={r._bold ? 'b' : ''}>{t.columns.map(c => <td key={c.key} className={c.right ? 'r' : ''} style={{ whiteSpace: 'pre' }}>{r[c.key] ?? ''}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <AutoPrint auto />
    </div>
  );
}
