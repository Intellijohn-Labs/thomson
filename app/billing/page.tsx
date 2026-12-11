import { db } from '../../lib/db';
import { getBillByNo, getNextBillNo } from '../actions';
import BillingScreen from './BillingScreen';

export const dynamic = 'force-dynamic';

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ bill?: string }> }) {
  const { bill } = await searchParams;
  const [customers, branches, feeds, nextBillNo, initialBill] = await Promise.all([
    db.customer.findMany({ orderBy: { name: 'asc' } }),
    db.branch.findMany({ orderBy: { name: 'asc' } }),
    db.feedItem.findMany({ orderBy: { sortOrder: 'asc' } }),
    getNextBillNo(),
    bill ? getBillByNo(Number(bill)) : Promise.resolve(null),
  ]);
  return <BillingScreen customers={customers} branches={branches} feeds={feeds} nextBillNo={nextBillNo} initialBill={initialBill} />;
}
