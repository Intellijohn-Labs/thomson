'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveStarts } from '../golive-actions';
import { Btn, Card, Field, Page, TextIn, useStatus } from '../ui/kit';

export type Check = { label: string; level: 'green' | 'amber' | 'red'; detail: string; fix?: string; download?: boolean };
type S = { credit: number; cash: number; purchase: number; receipt: number };
const dot = { green: 'bg-green-500', amber: 'bg-amber-400', red: 'bg-red-500' } as const;
const word = { green: 'OK', amber: 'Check', red: 'Needs work' } as const;

export default function GoLive({ checks, starts, hi }: { checks: Check[]; starts: S; hi: S }) {
  const router = useRouter();
  const st = useStatus();
  const s0 = (n: number) => (n ? String(n) : '');
  const [v, setV] = useState<Record<keyof S, string>>({ credit: s0(starts.credit), cash: s0(starts.cash), purchase: s0(starts.purchase), receipt: s0(starts.receipt) });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); const r = await saveStarts(v); setBusy(false);
    st.say(r.ok ? 'ok' : 'err', r.ok ? 'Starting numbers saved.' : r.error ?? 'Failed'); if (r.ok) router.refresh();
  };
  const fields: { k: keyof S; label: string }[] = [{ k: 'credit', label: 'Next Credit Sales bill number' }, { k: 'cash', label: 'Next Cash Sales bill number' }, { k: 'purchase', label: 'Next Purchase serial number' }, { k: 'receipt', label: 'Next Receipt number (RCT/...)' }];
  return (
    <Page title="Go-live Check" onLastEnter={save} actions={<>
      <Btn variant="primary" icon="save" loading={busy} onClick={save}>Save Starting Numbers</Btn>
      <Btn onClick={() => router.refresh()}>Check again</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn></>}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Checklist">
          <ul className="divide-y divide-slate-100">
            {checks.map(c => (
              <li key={c.label} className="flex items-start gap-3 py-2.5">
                <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${dot[c.level]}`} aria-hidden />
                <div className="min-w-0 flex-1"><div className="text-sm font-semibold text-slate-800">{c.label} <span className="ml-1 text-xs font-medium text-slate-500">{word[c.level]}</span></div>
                  <div className="text-sm text-slate-600">{c.detail}</div></div>
                {c.fix && c.level !== 'green' && (c.download ? <a className="btn" href={c.fix}>Backup now</a> : <Btn onClick={() => router.push(c.fix!)}>Open</Btn>)}
              </li>))}
          </ul>
        </Card>
        <Card title="Starting numbers">
          <p className="mb-3 text-sm text-slate-600">Moving from old software? Enter the number the next bill should get. Leave empty to carry on from the highest number already here. A number can never be lower than the highest one already used.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map(f => (
              <Field key={f.k} label={f.label} hint={`Highest used so far: ${hi[f.k] || 'none'}`}>
                <TextIn num inputMode="numeric" aria-label={f.label} value={v[f.k]} onChange={e => setV({ ...v, [f.k]: e.target.value.replace(/\D/g, '') })} />
              </Field>))}
          </div>
        </Card>
      </div>
      {st.bar}
    </Page>
  );
}
