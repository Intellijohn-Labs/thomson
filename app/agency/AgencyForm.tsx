'use client';
import { useRouter } from 'next/navigation';
import { Btn, Card, Page } from '../ui/kit';

type C = { name: string; outlet: string; address: string; gstin: string; phone: string; fromTally: boolean };

/** Read-only: the agency name and outlet names come from Tally Settings so the app always shows what is in Tally. */
export default function AgencyView({ c }: { c: C }) {
  const router = useRouter();
  const rows: [string, string][] = [['Agency name', c.name], ['Outlet (branch / godown)', c.outlet], ['Address', c.address], ['GSTIN', c.gstin], ['Phone', c.phone]];
  return (
    <Page title="Agency Address" actions={<>
      <Btn variant="primary" icon="file" onClick={() => router.push('/admin?tab=tally')}>Open Tally Settings</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn></>}>
      <Card title="Agency details" className="max-w-2xl">
        <p className="mb-3 text-sm text-slate-600">These come from Tally Settings. Change them there so they stay the same as in Tally.</p>
        {!c.fromTally && <p className="mb-3 rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-800">The Tally name is still empty in Tally Settings, so the built-in name and address are shown.</p>}
        <dl className="grid gap-3 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className={k === 'Agency name' || k === 'Address' ? 'sm:col-span-2' : ''}>
              <dt className="mb-1 text-sm font-medium text-slate-700">{k}</dt>
              <dd className="flex min-h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-slate-800">{v || '—'}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </Page>
  );
}
