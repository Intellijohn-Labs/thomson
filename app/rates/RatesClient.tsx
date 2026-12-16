'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { rateOn, type RateRow } from '../../lib/rates';
import { saveItems, saveRates } from '../rates-actions';
import { Btn, Card, Field, DateIn, Page, TextIn, dmy, useStatus } from '../ui/kit';
import { todayInput } from '../../lib/format';

type Item = { id: number; name: string; rate: number; bagWeight: number; sortOrder: number; active: boolean; tallyStockItem: string; productCode: string };
type Log = { id: number; item: string; forDate: string; oldRate: number; newRate: number; at: string; by: string };
const addDays = (s: string, n: number) => new Date(new Date(s + 'T00:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2));

export default function RatesClient({ items, rates, log }: { items: Item[]; rates: RateRow[]; log: Log[] }) {
  const router = useRouter();
  const st = useStatus();
  const [date, setDate] = useState(todayInput());
  const [onward, setOnward] = useState(true);
  const [busy, setBusy] = useState(false);
  const eff = (it: Item, d: string) => rateOn(it, rates, d);
  const [vals, setVals] = useState<Record<number, string>>(() => Object.fromEntries(items.map(i => [i.id, fmt(rateOn(i, rates, todayInput()))])));
  // when the date changes (or after a save) show the rates in force on that date
  useEffect(() => { setVals(Object.fromEntries(items.map(i => [i.id, fmt(rateOn(i, rates, date))]))); }, [date, rates, items]);

  const [ed, setEd] = useState<Record<number, { name: string; bagWeight: string; sortOrder: string; active: boolean }>>(
    () => Object.fromEntries(items.map(i => [i.id, { name: i.name, bagWeight: String(i.bagWeight), sortOrder: String(i.sortOrder), active: i.active }])));
  useEffect(() => { setEd(Object.fromEntries(items.map(i => [i.id, { name: i.name, bagWeight: String(i.bagWeight), sortOrder: String(i.sortOrder), active: i.active }]))); }, [items]);

  const prevDate = addDays(date, -1);
  const rateChanges = useMemo(() => items.filter(i => { const v = num(vals[i.id] ?? ''); return Number.isFinite(v) && v !== eff(i, date); }), [items, vals, date, rates]); // eslint-disable-line react-hooks/exhaustive-deps

  const doSaveRates = async () => {
    if (busy) return;
    if (!rateChanges.length) return st.say('err', 'No rate has been changed.');
    const lines = rateChanges.map(i => `${i.name} ${fmt(eff(i, date))} to ${vals[i.id]}`).join('; ');
    if (!(await st.ask(`Change rates for ${dmy(date)}${onward ? ' onwards' : ' (this date only)'}: ${lines}. Save?`))) return;
    setBusy(true);
    const r = await saveRates({ date, rates: Object.fromEntries(items.map(i => [i.id, num(vals[i.id] ?? '')]).filter(([, v]) => Number.isFinite(v as number))) as Record<number, number>, onward });
    setBusy(false);
    if (!r.ok) return st.say('err', r.error);
    st.say('ok', `Rates saved (${r.changed} changed).`); router.refresh();
  };

  const itemChanges = items.filter(i => { const e = ed[i.id]; return e && (e.name !== i.name || Number(e.bagWeight) !== i.bagWeight || Number(e.sortOrder) !== i.sortOrder || e.active !== i.active); });
  const doSaveItems = async () => {
    if (busy) return;
    if (!itemChanges.length) return st.say('err', 'No item has been changed.');
    const lines = itemChanges.map(i => { const e = ed[i.id]; const c: string[] = [];
      if (e.name !== i.name) c.push(`name ${i.name} to ${e.name}`); if (Number(e.bagWeight) !== i.bagWeight) c.push(`weight ${i.bagWeight} to ${e.bagWeight} kg`);
      if (Number(e.sortOrder) !== i.sortOrder) c.push(`order ${i.sortOrder} to ${e.sortOrder}`); if (e.active !== i.active) c.push(e.active ? 'active' : 'inactive'); return `${i.name}: ${c.join(', ')}`; }).join('; ');
    if (!(await st.ask(`Change items (new bills only, saved bills keep their own name and weight): ${lines}. Save?`))) return;
    setBusy(true);
    const r = await saveItems(items.map(i => ({ id: i.id, name: ed[i.id].name, bagWeight: Number(ed[i.id].bagWeight), sortOrder: Number(ed[i.id].sortOrder), active: ed[i.id].active })));
    setBusy(false);
    if (!r.ok) return st.say('err', r.error ?? 'Failed');
    st.say('ok', 'Items saved.'); router.refresh();
  };

  const copyYesterday = () => { setVals(Object.fromEntries(items.map(i => [i.id, fmt(eff(i, prevDate))]))); st.say('ok', `Filled with the rates for ${dmy(prevDate)}. Press Save to keep them.`); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); doSaveRates(); }
      else if (e.key === 'Escape' && !(document.activeElement as HTMLElement | null)?.matches?.('input')) router.push('/billing');
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  });

  const actions = (<>
    <Btn variant="primary" icon="save" disabled={busy} onClick={doSaveRates}>Save Rates <kbd className="!border-green-300 !bg-brand-dark !text-white">Ctrl+S</kbd></Btn>
    <Btn onClick={copyYesterday}>Copy yesterday&apos;s rates</Btn>
    <Btn disabled={busy} onClick={doSaveItems}>Save Items</Btn>
    <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close <kbd>Esc</kbd></Btn>
  </>);

  return (
    <Page title="Rates & Bags" actions={actions} onLastEnter={doSaveRates} status="ENTER = NEXT RATE. ENTER ON THE LAST RATE OR CTRL+S = SAVE. ESC = CLOSE.">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Today's Rates">
          <div className="mb-3 flex flex-wrap items-end gap-4">
            <Field label="Date"><DateIn aria-label="Rates date" className="w-36" value={date} onChange={d => d && setDate(d)} /></Field>
            <label className="mb-2 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={onward} onChange={e => setOnward(e.target.checked)} /> Apply from this date onwards</label>
          </div>
          <p className="mb-2 text-xs text-slate-500">A rate stays in force until the next dated rate. Unticked = this date only (the next day goes back to the earlier rate). Saved bills keep their own rate.</p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[13px] uppercase tracking-wide text-slate-500"><th className="py-1">Item</th><th className="py-1 text-right">Bag (kg)</th><th className="py-1 text-right">Rate</th><th className="py-1 text-right">{dmy(prevDate).slice(0, 5)}</th><th className="py-1 text-right">Diff</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {items.filter(i => i.active).map(i => { const p = eff(i, prevDate); const v = num(vals[i.id] ?? ''); const d = Number.isFinite(v) ? v - p : 0; return (
                <tr key={i.id}>
                  <td className="py-1 pr-2">{i.name}</td><td className="py-1 text-right tabular-nums">{i.bagWeight}</td>
                  <td className="w-28 py-1"><input data-f data-nav={`rate-${i.id}`} aria-label={`${i.name} rate`} className="inp num" inputMode="decimal" value={vals[i.id] ?? ''}
                    onChange={e => setVals({ ...vals, [i.id]: e.target.value.replace(/[^\d.]/g, '') })} onFocus={e => e.currentTarget.select()} /></td>
                  <td className="py-1 text-right tabular-nums text-slate-600">{fmt(p)}</td>
                  <td className={`py-1 text-right tabular-nums font-medium ${d > 0 ? 'text-red-600' : d < 0 ? 'text-green-700' : 'text-slate-400'}`}>{d > 0 ? '+' : ''}{fmt(d)}</td>
                </tr>); })}
            </tbody>
          </table>
        </Card>

        <Card title="Items and bag weights">
          <p className="mb-2 text-xs text-slate-500">Changes apply to new bills only. Saved bills keep their own name, weight and rate. Items with bills cannot be deleted: untick Active instead. The Tally stock item name and product code are read-only here.</p>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-[13px] uppercase tracking-wide text-slate-500"><th className="py-1">Name</th><th className="py-1">kg</th><th className="py-1">Order</th><th className="py-1">Active</th><th className="py-1">Tally stock item</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {items.map(i => ed[i.id] && (
                <tr key={i.id}>
                  <td className="py-1 pr-1"><input className="inp" aria-label={`${i.name} display name`} value={ed[i.id].name} onChange={e => setEd({ ...ed, [i.id]: { ...ed[i.id], name: e.target.value } })} /></td>
                  <td className="w-20 py-1 pr-1"><input className="inp num" aria-label={`${i.name} bag weight`} inputMode="decimal" value={ed[i.id].bagWeight}
                    onChange={e => { const w = e.target.value.replace(/[^\d.]/g, ''); const cur = ed[i.id]; const auto = /\d+(\.\d+)?\s*kg\s*$/i.test(cur.name) && w;
                      setEd({ ...ed, [i.id]: { ...cur, bagWeight: w, name: auto ? cur.name.replace(/\d+(\.\d+)?(\s*kg\s*)$/i, `${w}$2`) : cur.name } }); }} /></td>
                  <td className="w-16 py-1 pr-1"><input className="inp num" aria-label={`${i.name} order`} inputMode="numeric" value={ed[i.id].sortOrder} onChange={e => setEd({ ...ed, [i.id]: { ...ed[i.id], sortOrder: e.target.value.replace(/[^\d-]/g, '') } })} /></td>
                  <td className="py-1"><input type="checkbox" aria-label={`${i.name} active`} checked={ed[i.id].active} onChange={e => setEd({ ...ed, [i.id]: { ...ed[i.id], active: e.target.checked } })} /></td>
                  <td className="py-1 pl-2 text-slate-600" title={`Product code: ${i.productCode || '-'}`}>{i.tallyStockItem || '—'}</td>
                </tr>))}
            </tbody>
          </table></div>
        </Card>
      </div>

      <Card title="Rate history" className="mt-4">
        {log.length === 0 ? <p className="text-sm text-slate-500">No rate has been changed here yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-[13px] uppercase tracking-wide text-slate-500"><th className="py-1">Rate for date</th><th className="py-1">Item</th><th className="py-1 text-right">Old rate</th><th className="py-1 text-right">New rate</th><th className="py-1 pl-4">Changed on</th><th className="py-1">By</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{log.map(l => (
              <tr key={l.id}><td className="py-1">{dmy(l.forDate)}</td><td className="py-1">{l.item}</td><td className="py-1 text-right tabular-nums">{fmt(l.oldRate)}</td><td className="py-1 text-right tabular-nums font-medium">{fmt(l.newRate)}</td>
                <td className="py-1 pl-4 text-slate-600">{new Date(l.at).toLocaleString('en-GB')}</td><td className="py-1 text-slate-600">{l.by || '—'}</td></tr>))}</tbody>
          </table></div>)}
      </Card>
      {st.bar}
    </Page>
  );
}
