'use client';
import { useActionState } from 'react';
import { useRouter } from 'next/navigation';
import { changeLogin } from './actions';
import { Btn, Card, Field, Page, TextIn, Toast } from '../ui/kit';

export default function PasswordForm({ user, first }: { user: string; first: boolean }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(changeLogin, null);
  return (
    <Page title="Change Login" actions={<>
      <Btn variant="primary" icon="save" loading={pending} onClick={() => (document.getElementById('chg') as HTMLFormElement | null)?.requestSubmit()}>Save</Btn>
      {!first && <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn>}</>}>
      <Card title="Login name and password" className="max-w-xl">
        {first && <p className="mb-3 rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-800">You signed in with the first-run password. Please choose your own login name and password now.</p>}
        <form id="chg" action={action} className="grid gap-3 sm:grid-cols-2">
          <Field label="Current password" className="sm:col-span-2"><TextIn name="current" type="password" autoComplete="current-password" autoFocus aria-label="Current password" /></Field>
          <Field label="Login name" className="sm:col-span-2"><TextIn name="user" defaultValue={user} autoComplete="username" aria-label="Login name" /></Field>
          <Field label="New password" hint="At least 8 characters."><TextIn name="password" type="password" autoComplete="new-password" aria-label="New password" /></Field>
          <Field label="New password again"><TextIn name="again" type="password" autoComplete="new-password" aria-label="New password again" /></Field>
        </form>
      </Card>
      {state?.error && <Toast type="err">{state.error}</Toast>}
    </Page>
  );
}
