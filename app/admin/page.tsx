import { getBranchesByCode, getCustomers, getFeeds } from '../../lib/masters';
import AdminClient from './AdminClient';
import { loadTallySettings } from '../../lib/tallySettings';

export const dynamic = 'force-dynamic';

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const [settings, customers, branches, feeds] = await Promise.all([
    loadTallySettings(), getCustomers(), getBranchesByCode(), getFeeds(),
  ]);
  const initialTab = tab === 'branches' ? 'Branches' : tab === 'feeds' ? 'Items' : tab === 'tally' ? 'Tally' : 'Customers';
  return <AdminClient key={initialTab} initialTab={initialTab} settings={settings} customers={customers} branches={branches} feeds={feeds} />;
}
