'use client';
import { useActionState, useRef } from 'react';
import { Desk, Inp, Lbl, StatusBar, TBtn, Toolbar } from '../ui/win';
import { login } from './actions';

export default function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  const form = useRef<HTMLFormElement>(null);
  return (
    <Desk title="LOGIN" onLastEnter={() => form.current?.requestSubmit()}>
      <form ref={form} action={action}>
        <input type="hidden" name="next" value={next} />
        <Lbl x={8} y={12}>Please enter the password to continue.</Lbl>
        <Lbl x={8} y={52}>Password</Lbl>
        <Inp x={76} y={48} w={292} name="password" type="password" aria-label="Password" autoFocus autoComplete="current-password" />
        <Toolbar><TBtn w={80} type="submit" disabled={pending}>Login</TBtn></Toolbar>
        {state?.error && <StatusBar type="err">{state.error}</StatusBar>}
      </form>
    </Desk>
  );
}
