import { getBranchesByCode, getCashCustomers, getCustomers, getFeeds } from '../../lib/masters';
import { db } from '../../lib/db';
import AdminClient from './AdminClient';
import { loadTallySettings } from '../../lib/tallySettings';

export const dynamic = 'force-dynamic';

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const [settings, customers, cashCustomers, branches, feeds, headRows] = await Promise.all([
    loadTallySettings(), getCustomers(), getCashCustomers(), getBranchesByCode(), getFeeds(),
    tab === 'tally' ? db.setting.findMany({ where: { key: { startsWith: 'agency.' } } }) : Promise.resolve([]),
  ]);
  const heading = Object.fromEntries(headRows.map(r => [r.key.slice(7), r.value]));
  const initialTab = tab === 'branches' ? 'Branches' : tab === 'feeds' ? 'Items' : tab === 'tally' ? 'Tally' : tab === 'cashcustomers' ? 'CashCustomers' : 'Customers';
  return <AdminClient key={initialTab} initialTab={initialTab} settings={settings} heading={heading} customers={customers} cashCustomers={cashCustomers} branches={branches} feeds={feeds} />;
}
