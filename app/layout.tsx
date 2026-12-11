import './globals.css';
import type { Metadata } from 'next';
import { COMPANY } from '../lib/company';
import MenuBar from './MenuBar';

export const metadata: Metadata = { title: 'Thomson Agencies – Billing' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MenuBar company={COMPANY.name} />
        {children}
      </body>
    </html>
  );
}
