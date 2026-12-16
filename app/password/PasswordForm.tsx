'use client';
import { useActionState } from 'react';
import { useRouter } from 'next/navigation';
import { changeLogin } from './actions';
import { Btn, Card, Field, Page, TextIn, Toast } from '../ui/kit';

export default function PasswordForm({ user }: { user: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(changeLogin, null);
  return (
    <Page title="Change my password" actions={<>
      <Btn variant="primary" icon="save" loading={pending} onClick={() => (document.getElementById('chg') as HTMLFormElement | null)?.requestSubmit()}>Save</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn></>}>
      <Card title="Login name and password" className="max-w-xl">
        <form id="chg" action={action} className="grid gap-3 sm:grid-cols-2">
          <Field label="Current password" className="sm:col-span-2"><TextIn name="current" type="password" autoComplete="current-password" autoFocus aria-label="Current password" /></Field>
          <Field label="Login name" className="sm:col-span-2" hint="Your login name cannot be changed here."><div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5">{user}</div></Field>
          <Field label="New password" hint="At least 8 characters."><TextIn name="password" type="password" autoComplete="new-password" aria-label="New password" /></Field>
          <Field label="New password again"><TextIn name="again" type="password" autoComplete="new-password" aria-label="New password again" /></Field>
        </form>
      </Card>
      {state?.error && <Toast type="err">{state.error}</Toast>}
    </Page>
  );
}
