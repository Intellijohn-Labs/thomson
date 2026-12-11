import { db } from '../../lib/db';
import AdminClient from './AdminClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const [customers, branches, feeds] = await Promise.all([
    db.customer.findMany({ orderBy: { name: 'asc' } }),
    db.branch.findMany({ orderBy: { code: 'asc' } }),
    db.feedItem.findMany({ orderBy: { sortOrder: 'asc' } }),
  ]);
  return <AdminClient customers={customers} branches={branches} feeds={feeds} />;
}
