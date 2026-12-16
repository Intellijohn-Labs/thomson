import './globals.css';
import type { Metadata } from 'next';
import { getCompany } from '../lib/agency';
import MenuBar from './MenuBar';

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getCompany()).short} – Billing` };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MenuBar company={(await getCompany()).short} />
        {children}
      </body>
    </html>
  );
}
