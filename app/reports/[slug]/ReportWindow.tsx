'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { runReport } from '../../report-actions';
import type { ReportTable } from '../../../lib/reports';
import { Btn, Icon, tableWrap } from '../../ui/kit';
import { dmy, parseDmy } from '../../ui/kit';

/** Small report window (red monospace labels). View shows the report below, Print opens an A4 page, Excel downloads a CSV. */
export default function ReportWindow(p: { slug: string; form: string; title: string; mode: 'bills' | 'dates'; askType: boolean; first: number | null; last: number | null }) {
  const router = useRouter();
  const [from, setFrom] = useState(p.mode === 'bills' ? String(p.first ?? '') : '');
  const [to, setTo] = useState(p.mode === 'bills' ? String(p.last ?? '') : '');
  const [type, setType] = useState('C');
  const [act, setAct] = useState('V');
  const [table, setTable] = useState<ReportTable | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const params = () => {
    if (p.mode === 'bills') return { from: from.replace(/\D/g, ''), to: to.replace(/\D/g, '') };
    const f = from.trim() ? parseDmy(from) : '', t = to.trim() ? parseDmy(to) : '';
    if ((from.trim() && !f) || (to.trim() && !t)) throw new Error('Type the date as dd/mm/yyyy.');
    return { from: f || '', to: t || '', type: type.toUpperCase() === 'K' ? 'cash' : 'credit' };
  };
  const run = async () => {
    setErr('');
    let q: Record<string, string>;
    try { q = params() as Record<string, string>; } catch (e: any) { return setErr(e.message); }
    const a = act.trim().toUpperCase() || 'V';
    const qs = new URLSearchParams({ slug: p.slug, ...Object.fromEntries(Object.entries(q).filter(([, v]) => v)) }).toString();
    if (a === 'P') return void window.open(`/reports/print?${qs}`, '_blank');
    if (a === 'E') { window.location.href = `/api/report?${qs}`; return; }
    if (a !== 'V') return setErr('Type V (view), P (print) or E (excel).');
    setBusy(true);
    try { setTable(await runReport(p.slug, q)); } finally { setBusy(false); }
  };

  const fields = [
    { label: p.mode === 'bills' ? 'BILL NO. FROM..' : 'DATE FROM..', val: from, set: setFrom, ph: p.mode === 'dates' ? 'dd/mm/yyyy' : '' },
    { label: p.mode === 'bills' ? 'BILL NO. UPTO..' : 'DATE UPTO..', val: to, set: setTo, ph: p.mode === 'dates' ? 'dd/mm/yyyy' : '' },
    ...(p.askType ? [{ label: 'CREDIT / CASH (C OR K)', val: type, set: setType, ph: '' }] : []),
    { label: 'VIEW/PRINT/EXCEL (V, P OR E)', val: act, set: setAct, ph: '' },
  ];
  const onKey = (i: number) => (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { router.push('/billing'); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (i < fields.length - 1) refs.current[i + 1]?.focus(); else run();
  };

  return (
    <main className="min-h-[calc(100vh-57px)] bg-slate-50 px-4 py-6">
      <div className="mx-auto w-[95vw] max-w-md overflow-hidden rounded-lg border border-slate-300 bg-white shadow-md">
        <div className="bg-slate-800 px-4 py-2 text-sm font-semibold tracking-wide text-white">{p.form} {p.title}</div>
        <div className="space-y-3 p-4">
          {fields.map((f, i) => {
            const last = i === fields.length - 1;
            return (
              <label key={f.label} className="flex items-center justify-between gap-3">
                <span className="rpt-label">{f.label}</span>
                <input ref={el => { refs.current[i] = el; }} aria-label={f.label} autoFocus={i === 0} autoComplete="off" placeholder={f.ph}
                  className={`rpt-in ${last || (p.askType && i === 2) ? 'w-14 text-center' : 'w-36 text-right'}`} maxLength={last || (p.askType && i === 2) ? 1 : 12}
                  value={f.val} onFocus={e => e.currentTarget.select()} onChange={e => f.set(e.target.value)} onKeyDown={onKey(i)} />
              </label>
            );
          })}
          {err && <p className="text-sm font-medium text-red-600">{err}</p>}
          <div className="flex gap-2 pt-1">
            <Btn variant="primary" icon="check" loading={busy} onClick={run}>Run</Btn>
            <Btn icon="x" onClick={() => router.push('/billing')}>Close</Btn>
          </div>
        </div>
      </div>

      {table && (
        <div className="mx-auto mt-5 max-w-[1100px]">
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <div><div className="text-base font-semibold text-slate-900">{table.title}</div><div className="text-xs text-slate-500">{table.subtitle}</div></div>
            <div className="ml-auto flex gap-2">
              <Btn icon="printer" onClick={() => { setAct('P'); const q = new URLSearchParams({ slug: p.slug, ...Object.fromEntries(Object.entries(params()).filter(([, v]) => v) as [string, string][]) }); window.open(`/reports/print?${q}`, '_blank'); }}>Print</Btn>
              <Btn icon="download" onClick={() => { const q = new URLSearchParams({ slug: p.slug, ...Object.fromEntries(Object.entries(params()).filter(([, v]) => v) as [string, string][]) }); window.location.href = `/api/report?${q}`; }}>Excel</Btn>
            </div>
          </div>
          <div className={`${tableWrap} max-h-[60vh]`}>
            <table className="w-full text-sm">
              <thead><tr>{table.columns.map(c => <th key={c.key} className={`sticky top-0 whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 ${c.right ? 'text-right' : 'text-left'}`}>{c.label}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {table.rows.map((r, i) => (
                  <tr key={i} className={r._bold ? 'bg-slate-50 font-semibold' : ''}>
                    {table.columns.map(c => <td key={c.key} className={`whitespace-pre px-3 py-1.5 ${c.right ? 'text-right tabular-nums' : ''}`}>{r[c.key] ?? ''}</td>)}
                  </tr>
                ))}
                {table.rows.length <= 1 && <tr><td colSpan={table.columns.length} className="p-6 text-center text-slate-500">No records in this range.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
