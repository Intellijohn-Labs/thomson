'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveAgency } from '../agency-actions';
import { Btn, Card, Field, Page, TextIn, useStatus } from '../ui/kit';

export default function AgencyForm({ initial }: { initial: Record<string, string> }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const st = useStatus();
  const save = () => start(async () => {
    const r = await saveAgency(v);
    st.say(r.ok ? 'ok' : 'err', r.ok ? 'Saved.' : r.error ?? 'Failed'); if (r.ok) router.refresh();
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Page title="Agency Address" onLastEnter={save} actions={<>
      <Btn variant="primary" icon="save" loading={pending} onClick={save}>Save</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn></>}>
      <Card title="Agency details" className="max-w-2xl">
        <p className="mb-3 text-sm text-slate-600">Shown in the menu bar, on printed bills and on printed reports.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Agency name" className="sm:col-span-2"><TextIn aria-label="Agency name" autoFocus value={v.name} onChange={set('name')} /></Field>
          <Field label="Address" className="sm:col-span-2"><TextIn aria-label="Address" value={v.address} onChange={set('address')} /></Field>
          <Field label="GSTIN"><TextIn aria-label="GSTIN" value={v.gstin} onChange={set('gstin')} /></Field>
          <Field label="Phone"><TextIn aria-label="Phone" inputMode="tel" value={v.phone} onChange={set('phone')} /></Field>
        </div>
      </Card>
      {st.bar}
    </Page>
  );
}
