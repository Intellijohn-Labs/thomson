import './globals.css';
import type { Metadata } from 'next';
import { getCompany } from '../lib/agency';
import { cookies } from 'next/headers';
import { AUTH_COOKIE } from '../lib/auth';
import MenuBar from './MenuBar';
import { usingDefaultLogin } from '../lib/password';

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getCompany()).short} – Billing` };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {(await cookies()).has(AUTH_COOKIE) && (await usingDefaultLogin()) && <div role="alert" className="bg-red-600 px-3 py-1.5 text-center text-sm font-semibold text-white print:hidden">The first-run password is still in use. Open File &gt; Change Login and choose your own.</div>}
        <MenuBar company={(await getCompany()).short} />
        {children}
      </body>
    </html>
  );
}
