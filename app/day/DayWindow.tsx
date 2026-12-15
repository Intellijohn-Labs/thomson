'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { closeDay, dayInfo, openDay } from '../day-actions';
import { Btn, DateIn, useStatus } from '../ui/kit';
import { todayInput } from '../../lib/format';

const dmy = (iso: string) => iso.split('-').reverse().join('/');

/** Day Sales Closing / Opening. A closed day's bills cannot be edited or deleted; their Tally status is never changed by this. */
export default function DayWindow({ mode, closed }: { mode: 'open' | 'close'; closed: string[] }) {
  const router = useRouter();
  const st = useStatus();
  const [pending, start] = useTransition();
  const [date, setDate] = useState(mode === 'open' ? closed[0] ?? '' : todayInput());
  const [info, setInfo] = useState<{ credit: number; cash: number; closed: boolean } | null>(null);
  useEffect(() => { if (date) dayInfo(date).then(setInfo); else setInfo(null); }, [date, closed]);

  const run = async () => {
    if (!date) return st.say('err', mode === 'open' ? 'Choose a closed day.' : 'Enter the date.');
    if (mode === 'close') {
      if (info?.closed) return st.say('err', `${dmy(date)} is already closed.`);
      if (!(await st.ask(`Close ${dmy(date)}? Its bills cannot be edited or deleted until you open the day again.`))) return;
    } else if (!(await st.ask(`Open ${dmy(date)} for changes again?`))) return;
    start(async () => {
      const r = mode === 'close' ? await closeDay(date) : await openDay(date);
      if (!r.ok) return st.say('err', r.error ?? 'Failed');
      st.say('ok', mode === 'close' ? `${dmy(date)} closed.` : `${dmy(date)} opened.`); router.refresh();
    });
  };

  return (
    <main className="min-h-[calc(100vh-57px)] bg-slate-50 px-4 py-6" onKeyDown={e => { if (e.key === 'Escape') router.push('/billing'); }}>
      <div className="mx-auto w-[95vw] max-w-md overflow-hidden rounded-lg border border-slate-300 bg-white shadow-md">
        <div className="bg-slate-800 px-4 py-2 text-sm font-semibold tracking-wide text-white">{mode === 'close' ? 'DAY SALES CLOSING' : 'DAY SALES OPENING'}</div>
        <div className="space-y-3 p-4">
          {mode === 'close'
            ? <label className="flex items-center justify-between gap-3"><span className="rpt-label">DATE</span><DateIn aria-label="Date" value={date} onChange={setDate} className="!w-40 text-right" /></label>
            : <label className="flex items-center justify-between gap-3"><span className="rpt-label">CLOSED DAY</span>
                <select className="inp !w-40" aria-label="Closed day" value={date} onChange={e => setDate(e.target.value)}>
                  {!closed.length && <option value="">- none closed -</option>}{closed.map(d => <option key={d} value={d}>{dmy(d)}</option>)}</select></label>}
          {info && <p className="text-sm text-slate-600">{`${info.credit} credit bill(s) and ${info.cash} cash bill(s) on this day.${info.closed ? ' The day is closed.' : ''}`}</p>}
          <p className="text-xs text-slate-500">Closing locks bills against edit and delete only. Sending to Tally and “Mark as Sent” still work.</p>
          <div className="flex gap-2">
            <Btn variant="primary" icon="check" loading={pending} disabled={mode === 'open' && !closed.length} onClick={run}>{mode === 'close' ? 'Close day' : 'Open day'}</Btn>
            <Btn icon="x" onClick={() => router.push('/billing')}>Close window</Btn>
          </div>
          {closed.length > 0 && <div className="border-t border-slate-100 pt-2 text-xs text-slate-500">Closed days: {closed.slice(0, 12).map(dmy).join(', ')}{closed.length > 12 ? ' ...' : ''}</div>}
        </div>
      </div>
      {st.bar}
    </main>
  );
}
