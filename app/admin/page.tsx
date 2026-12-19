import { getBranchesByCode, getCashCustomers, getCustomers, getFeeds } from '../../lib/masters';
import { db } from '../../lib/db';
import AdminClient from './AdminClient';
import { loadTallySettings } from '../../lib/tallySettings';

export const dynamic = 'force-dynamic';

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const [settings, customers, cashCustomers, branches, feeds, headRows, waiting] = await Promise.all([
    loadTallySettings(), getCustomers(), getCashCustomers(), getBranchesByCode(), getFeeds(),
    tab === 'tally' ? db.setting.findMany({ where: { key: { startsWith: 'agency.' } } }) : Promise.resolve([]),
    tab === 'tally' ? Promise.all([db.bill.count({ where: { tallyStatus: 'Pending' } }), db.receipt.count({ where: { tallyStatus: 'Pending' } }), db.purchase.count({ where: { tallyStatus: 'Pending' } })])
      .then(([bills, receipts, purchases]) => ({ bills, receipts, purchases })) : Promise.resolve(undefined),
  ]);
  const heading = Object.fromEntries(headRows.map(r => [r.key.slice(7), r.value]));
  const initialTab = tab === 'branches' ? 'Branches' : tab === 'feeds' ? 'Items' : tab === 'tally' ? 'Tally' : tab === 'cashcustomers' ? 'CashCustomers' : 'Customers';
  return <AdminClient key={initialTab} initialTab={initialTab} settings={settings} heading={heading} waiting={waiting} customers={customers} cashCustomers={cashCustomers} branches={branches} feeds={feeds} />;
}
