import { db } from '../../lib/db';
import AdminClient from './AdminClient';
import { loadTallySettings } from '../../lib/tallySettings';

export const dynamic = 'force-dynamic';

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const settings = await loadTallySettings();
  const [customers, branches, feeds] = await Promise.all([
    db.customer.findMany({ orderBy: { name: 'asc' } }),
    db.branch.findMany({ orderBy: { code: 'asc' } }),
    db.feedItem.findMany({ orderBy: { sortOrder: 'asc' } }),
  ]);
  const initialTab = tab === 'branches' ? 'Branches' : tab === 'feeds' ? 'Feed Items' : tab === 'tally' ? 'Tally Settings' : 'Customers';
  return <AdminClient key={initialTab} initialTab={initialTab} settings={settings} customers={customers} branches={branches} feeds={feeds} />;
}
