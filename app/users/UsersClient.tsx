'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addStaff, removeStaff, saveRegistrationCode } from './actions';
import { Btn, Card, Field, Page, PassIn, TextIn, useStatus } from '../ui/kit';

export default function UsersClient({ users, me, regSource }: { users: { name: string; createdAt: string }[]; me: string; regSource: string }) {
  const router = useRouter();
  const st = useStatus();
  const [f, setF] = useState({ name: '', pw: '', again: '' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true); const r = await addStaff(f.name, f.pw, f.again); setBusy(false);
    st.say(r.ok ? 'ok' : 'err', r.ok ? `Account ${f.name} created.` : r.error ?? 'Failed');
    if (r.ok) { setF({ name: '', pw: '', again: '' }); router.refresh(); }
  };
  const remove = async (name: string) => {
    if (!(await st.ask(`Remove the account ${name}? They will not be able to sign in again.`))) return;
    const r = await removeStaff(name); st.say(r.ok ? 'ok' : 'err', r.ok ? `${name} removed.` : r.error ?? 'Failed'); if (r.ok) router.refresh();
  };
  const saveCode = async () => {
    const r = await saveRegistrationCode(code); st.say(r.ok ? 'ok' : 'err', r.ok ? (code.trim() ? 'Registration code saved.' : 'The saved code was cleared (THOMSON-ADMIN still works).') : r.error ?? 'Failed');
    if (r.ok) { setCode(''); router.refresh(); }
  };
  return (
    <Page title="Manage Users" onLastEnter={add} actions={<>
      <Btn variant="primary" icon="save" loading={busy} onClick={add}>Create account</Btn>
      <Btn onClick={() => router.push('/password')}>Change my password</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn></>}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Accounts">
          {users.length === 0 ? <p className="text-sm text-slate-600">No account yet.</p> : (
            <ul className="divide-y divide-slate-100">{users.map(u => (
              <li key={u.name} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1 text-sm font-medium text-slate-800">{u.name}{u.name.toLowerCase() === me.toLowerCase() && <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand">you</span>}</div>
                {u.name.toLowerCase() !== me.toLowerCase() && <Btn variant="danger" onClick={() => remove(u.name)}>Remove</Btn>}
              </li>))}</ul>)}
        </Card>
        <Card title="Add a staff account">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email ID" className="sm:col-span-2"><TextIn type="email" placeholder="name@thomsonagencies.in" aria-label="Email ID" autoComplete="email" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Password" hint="At least 8 characters."><PassIn  aria-label="Password" autoComplete="new-password" value={f.pw} onChange={e => setF({ ...f, pw: e.target.value })} /></Field>
            <Field label="Confirm password"><PassIn  aria-label="Confirm password" autoComplete="new-password" value={f.again} onChange={e => setF({ ...f, again: e.target.value })} /></Field>
          </div>
          <p className="mt-3 text-xs text-slate-500">Every account can use the whole app, create and remove accounts. Rate changes are logged with the account name.</p>
        </Card>
      </div>
      <Card title="Create Account on the login page" className="mt-4 max-w-2xl">
        <p className="mb-2 text-sm text-slate-600">People who know the Admin Registration Code can create their own account from the login window. Registration is currently: <b>{regSource}</b>.</p>
        {regSource.startsWith('server') ? <p className="text-sm text-slate-600">The code is set on the server, so it cannot be changed here.</p> : (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="New registration code" hint="At least 8 characters. Optional extra code. Leave empty and save to clear it." className="min-w-[16rem] flex-1"><TextIn aria-label="Registration code" autoComplete="off" value={code} onChange={e => setCode(e.target.value)} /></Field>
            <Btn onClick={saveCode}>Save code</Btn>
          </div>)}
      </Card>
      {st.bar}
    </Page>
  );
}
