'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COMPANY } from '../../lib/company';
import { amountInWords, fmtDate, money, num } from '../../lib/format';
import type { PrintBill } from '../../lib/dotmatrix';
import {
  PRESETS, type PresetKey, type PrintSettings, loadPrintSettings, marginsOf, resolve, savePrintSettings, DEFAULTS,
} from '../../lib/printSettings';

const PX_PER_MM = 96 / 25.4;

function Invoice({ b, s, layout }: { b: PrintBill; s: PrintSettings; layout: 'wide' | 'thermal' | 'dot' }) {
  const items = b.items.filter(i => i.qty > 0);
  const branches = b.branches.filter(x => x.qty > 0);
  const addr = [b.customer.address, b.customer.place].filter(Boolean).join(', ');
  const co: { name: string; short: string; outlet?: string; address: string; gstin: string; phone: string } = b.company ?? COMPANY;

  if (layout === 'thermal') {
    const dash = <div className="my-1.5 border-t border-dashed border-black" />;
    return (
      <div className="text-black">
        <div className="text-center text-[1.15em] font-extrabold leading-tight">{co.name}</div>
        <div className="text-center text-[0.85em]">{b.voucherType ?? COMPANY.voucherType}</div>
        {dash}
        <div className="flex justify-between font-semibold"><span>Bill #{b.billNo}</span><span>{fmtDate(b.date)}</span></div>
        <div className="mt-1 font-bold">{b.customer.name}</div>
        {addr && <div className="text-[0.85em]">{addr}</div>}
        {s.showGstin && b.customer.gstin && <div className="text-[0.85em]">GSTIN: {b.customer.gstin}</div>}
        {dash}
        {items.map((i, k) => (
          <div key={k} className="mb-1">
            <div className="font-bold">{i.name}</div>
            <div className="flex justify-between tabular-nums"><span>{num(i.qty)} × {money(i.rate)}</span><span>{money(i.amount)}</span></div>
          </div>
        ))}
        {dash}
        <div className="flex justify-between"><span>Total Bags</span><b>{num(b.totalQty)}</b></div>
        <div className="flex justify-between"><span>Subtotal</span><span>{money(b.totalAmount)}</span></div>
        {b.tcs > 0 && <div className="flex justify-between"><span>TCS {b.tcsRate}%</span><span>{money(b.tcs)}</span></div>}
        <div className="mt-1 flex justify-between border-y border-black py-1 text-[1.15em] font-extrabold"><span>TOTAL</span><span>{money(b.grandTotal)}</span></div>
        <div className="mt-1 text-[0.8em]">{amountInWords(b.grandTotal)}</div>
        {s.showBranches && branches.length > 0 && <>{dash}<div className="font-bold">Branches</div>
          {branches.map((x, k) => <div key={k} className="flex justify-between text-[0.9em]"><span>{x.code} {x.name}</span><span>{num(x.qty)}</span></div>)}</>}
        {s.showRemarks && b.remarks && <>{dash}<div className="text-[0.9em]">Remarks: {b.remarks}</div></>}
        {s.showSignature && <div className="mt-6 border-t border-black pt-0.5 text-center text-[0.8em]">Signature</div>}
        {dash}
        <div className="text-center text-[0.8em]">Thank you</div>
      </div>
    );
  }

  const dot = layout === 'dot';
  const cell = dot ? 'border border-black px-1.5 py-0.5' : 'border border-slate-400 px-2 py-1';
  const head = dot ? 'font-bold' : 'bg-slate-100 font-semibold';
  return (
    <div className={`text-black ${dot ? 'font-mono' : ''}`}>
      <div className="flex items-start justify-between gap-6 border-b-2 border-black pb-2">
        <div>
          <div className="text-[1.35em] font-extrabold leading-tight">{co.name}</div>
          <div className="text-[0.85em]">{co.outlet && `${co.outlet} · `}{co.address}</div>
          {s.showGstin && co.gstin && <div className="text-[0.85em]">GSTIN: {co.gstin}</div>}
        </div>
        <div className="text-right">
          <div className="text-[0.85em] font-bold tracking-widest">{b.voucherType ?? COMPANY.voucherType}</div>
          <div className="text-[1.1em] font-bold">Bill No: {b.billNo}</div>
          <div>Date: {fmtDate(b.date)}</div>
        </div>
      </div>
      <div className="my-2 flex flex-wrap gap-x-8 gap-y-0.5">
        <div><span className="opacity-70">To: </span><b>{b.customer.name}</b></div>
        {addr && <div>{addr}</div>}
        {s.showGstin && b.customer.gstin && <div>GSTIN: {b.customer.gstin}</div>}
      </div>
      {s.showBranches && branches.length > 0 && (
        <div className="mb-2">
          <div className="mb-0.5 text-[0.85em] font-bold uppercase">Branch allocation</div>
          <div className="flex flex-wrap gap-x-5 gap-y-0.5 text-[0.92em]">
            {branches.map((x, k) => <span key={k}>{x.code} {x.name} <b>({num(x.qty)})</b></span>)}
          </div>
        </div>
      )}
      <table className="w-full border-collapse">
        <thead><tr className={head}><th className={`${cell} w-8 text-left`}>#</th><th className={`${cell} text-left`}>Particulars</th>
          <th className={`${cell} text-right`}>Qty</th><th className={`${cell} text-right`}>Rate</th><th className={`${cell} text-right`}>Amount</th></tr></thead>
        <tbody>
          {items.map((i, k) => (
            <tr key={k}><td className={cell}>{k + 1}</td><td className={cell}>{i.name}</td>
              <td className={`${cell} text-right tabular-nums`}>{num(i.qty)}</td><td className={`${cell} text-right tabular-nums`}>{money(i.rate)}</td>
              <td className={`${cell} text-right tabular-nums`}>{money(i.amount)}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex items-start justify-between gap-6">
        <div className="max-w-[55%] text-[0.9em]">
          <div><b>In words:</b> {amountInWords(b.grandTotal)}</div>
          {s.showRemarks && b.remarks && <div className="mt-1"><b>Remarks:</b> {b.remarks}</div>}
        </div>
        <div className={`min-w-[40%] ${dot ? 'border border-black' : 'rounded border border-slate-400'} p-2 tabular-nums`}>
          <div className="flex justify-between"><span>Total Bags</span><b>{num(b.totalQty)}</b></div>
          <div className="flex justify-between"><span>Subtotal</span><span>{money(b.totalAmount)}</span></div>
          {b.tcs > 0 && <div className="flex justify-between"><span>TCS {b.tcsRate}%</span><span>{money(b.tcs)}</span></div>}
          <div className="mt-1 flex justify-between border-t border-black pt-1 text-[1.15em] font-extrabold"><span>Grand Total</span><span>{money(b.grandTotal)}</span></div>
        </div>
      </div>
      {s.showSignature && (
        <div className="mt-10 flex justify-between text-[0.85em]">
          <span className="border-t border-black px-6 pt-0.5">Receiver&apos;s Signature</span>
          <span className="border-t border-black px-6 pt-0.5">For {co.short}</span>
        </div>
      )}
    </div>
  );
}

export default function PrintModal({ bill, onClose }: { bill: PrintBill; onClose: () => void }) {
  const [s, setS] = useState<PrintSettings>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [contentMm, setContentMm] = useState(0);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setS(loadPrintSettings()); setReady(true); }, []);
  // flag read by the top menu so F3 / F4 do nothing while this modal is open
  useEffect(() => { document.body.dataset.printOpen = '1'; return () => { delete document.body.dataset.printOpen; }; }, []);
  useEffect(() => { if (ready) savePrintSettings(s); }, [s, ready]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); window.print(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const { w, h, layout } = resolve(s);
  const m = s.margins;
  useLayoutEffect(() => {
    if (innerRef.current) setContentMm(Math.ceil(innerRef.current.offsetHeight / PX_PER_MM) + 1);
  });
  const pageH = h ?? Math.max(60, contentMm + m.t + m.b);
  const set = (p: Partial<PrintSettings>) => setS(x => ({ ...x, ...p }));
  const pickPreset = (k: PresetKey) => {
    const p = PRESETS[k];
    set({ preset: k, margins: marginsOf(p.margin), landscape: false, ...(k === 'custom' ? {} : {}) });
  };
  const fixedSize = s.preset === 't80' || s.preset === 't58';
  const fs = 12 * (s.scale / 100);
  const inp = 'inp !w-16 !py-1 text-center';

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-slate-900/60 p-3 backdrop-blur-sm print:static print:bg-transparent print:p-0">
      <style>{`
        @page { size: ${w}mm ${pageH}mm; margin: ${m.t}mm ${m.r}mm ${m.b}mm ${m.l}mm; }
        @media print {
          html, body { background: #fff !important; }
          body * { visibility: hidden !important; }
          #print-root, #print-root * { visibility: visible !important; }
          #print-root { position: absolute !important; left: 0; top: 0; width: ${w - m.l - m.r}mm !important; min-height: 0 !important; padding: 0 !important; box-shadow: none !important; margin: 0 !important; }
          ${layout === 'dot' ? '#print-root * { background: transparent !important; }' : ''}
        }
      `}</style>

      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col overflow-hidden rounded-md bg-white shadow-md print:hidden">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-slate-200 p-4">
          <div>
            <h2 className="text-base font-bold">Print / Preview · Bill {bill.billNo}</h2>
            <p className="text-xs text-slate-500">Settings are remembered for next time · Ctrl+P prints · Esc closes</p>
          </div>
          <div className="ml-auto flex gap-2">
            <button autoFocus className="whitespace-nowrap rounded-md bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700" onClick={() => window.print()}>🖨 Print</button>
            <button className="whitespace-nowrap rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50" onClick={onClose}>Close</button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 md:grid-cols-[320px_1fr]">
          {/* Controls */}
          <aside className="space-y-5 overflow-auto border-r border-slate-200 bg-slate-50 p-4 text-sm">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Paper size</label>
              <select className="inp !py-2" value={s.preset} onChange={e => pickPreset(e.target.value as PresetKey)}>
                {(Object.keys(PRESETS) as PresetKey[]).map(k => <option key={k} value={k}>{PRESETS[k].label}</option>)}
              </select>
              {s.preset === 'custom' && (
                <div className="mt-2 flex items-center gap-2">
                  <label className="text-xs">Width (mm)<input type="number" min={30} className="inp mt-0.5" value={s.customW} onChange={e => set({ customW: +e.target.value || 0 })} /></label>
                  <label className="text-xs">Height (mm)<input type="number" min={30} className="inp mt-0.5" value={s.customH} onChange={e => set({ customH: +e.target.value || 0 })} /></label>
                </div>
              )}
            </div>

            {!fixedSize && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Orientation</label>
                <div className="inline-flex overflow-hidden rounded-md border border-slate-300 bg-white">
                  {[false, true].map(l => (
                    <button key={String(l)} onClick={() => set({ landscape: l })}
                      className={`px-4 py-1.5 ${s.landscape === l ? 'bg-emerald-600 text-white' : 'hover:bg-slate-50'}`}>{l ? 'Landscape' : 'Portrait'}</button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 flex justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <span>Font scale</span><span className="text-slate-800">{s.scale}%</span></label>
              <div className="flex items-center gap-2">
                <button className="rounded border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100" onClick={() => set({ scale: Math.max(80, s.scale - 5) })}>−</button>
                <input type="range" min={80} max={130} step={5} value={s.scale} className="flex-1 accent-emerald-600" onChange={e => set({ scale: +e.target.value })} />
                <button className="rounded border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100" onClick={() => set({ scale: Math.min(130, s.scale + 5) })}>+</button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Margins (mm)</label>
              <div className="mb-2 inline-flex overflow-hidden rounded-md border border-slate-300 bg-white">
                {([['Compact', 3], ['Normal', 8], ['Wide', 15]] as const).map(([l, v]) => (
                  <button key={l} onClick={() => set({ margins: marginsOf(v) })}
                    className={`px-3 py-1.5 ${m.t === v && m.r === v && m.b === v && m.l === v ? 'bg-emerald-600 text-white' : 'hover:bg-slate-50'}`}>{l}</button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] uppercase text-slate-500">
                {(['t', 'r', 'b', 'l'] as const).map(k => (
                  <label key={k}>{{ t: 'Top', r: 'Right', b: 'Bottom', l: 'Left' }[k]}
                    <input type="number" min={0} className={inp + ' !w-full mt-0.5'} value={m[k]} onChange={e => set({ margins: { ...m, [k]: Math.max(0, +e.target.value || 0) } })} /></label>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Show on bill</label>
              <div className="space-y-1.5">
                {([['showGstin', 'GSTIN'], ['showBranches', 'Branch breakdown'], ['showRemarks', 'Remarks'], ['showSignature', 'Signature line']] as const).map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={s[k]} onChange={e => set({ [k]: e.target.checked })} /> {l}</label>
                ))}
              </div>
            </div>
            <button className="text-xs text-slate-500 underline" onClick={() => setS(DEFAULTS)}>Reset to defaults</button>
            <p className="text-xs text-slate-500">In the print dialog, set paper size to match and turn <b>Margins: None</b> and <b>Headers/footers: off</b>.</p>
          </aside>

          {/* Preview */}
          <div className="overflow-auto bg-slate-300/60 p-6">
            <div className="mb-2 text-center text-xs text-slate-600">{w} × {Math.round(pageH)} mm · {layout === 'thermal' ? 'Thermal receipt' : layout === 'dot' ? 'Dot matrix' : 'Invoice'} layout</div>
            <div id="print-root" className="mx-auto bg-white shadow-lg"
              style={{ width: `${w}mm`, minHeight: h ? `${h}mm` : undefined, padding: `${m.t}mm ${m.r}mm ${m.b}mm ${m.l}mm`,
                fontSize: `${fs}px`, lineHeight: 1.35, fontFamily: layout === 'dot' ? undefined : 'ui-sans-serif, system-ui, sans-serif' }}>
              <div ref={innerRef}><Invoice b={bill} s={s} layout={layout} /></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
