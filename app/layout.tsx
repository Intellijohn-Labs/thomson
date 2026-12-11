import './globals.css';
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Thomson Agencies – Billing' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="print:hidden flex items-center gap-6 bg-brand-dark px-4 py-2 text-white">
          <span className="font-bold tracking-wide">THOMSON</span>
          <nav className="flex gap-1 text-sm">
            {[['/billing', 'Billing'], ['/bills', 'Bills & Tally'], ['/receipts', 'Receipts'], ['/admin', 'Admin']].map(([h, l]) => (
              <Link key={h} href={h} className="rounded px-3 py-1 hover:bg-white/15">{l}</Link>
            ))}
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
