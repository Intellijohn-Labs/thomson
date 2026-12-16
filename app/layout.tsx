import './globals.css';
import type { Metadata } from 'next';
import { getCompany } from '../lib/agency';
import { cookies } from 'next/headers';
import { AUTH_COOKIE } from '../lib/auth';
import MenuBar from './MenuBar';
import { redirect } from 'next/navigation';
import { cachedUserNames, sessionUser } from '../lib/password';

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getCompany()).short} – Billing` };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // an account that was removed while its owner was still signed in is signed out on the next page
  const me = await sessionUser();
  const names = await cachedUserNames();
  if (me && me !== 'local' && names.length && !names.some(n => n.toLowerCase() === me.toLowerCase())) redirect('/logout');
  return (
    <html lang="en">
      <body>
        <MenuBar company={(await getCompany()).short} />
        {children}
      </body>
    </html>
  );
}
