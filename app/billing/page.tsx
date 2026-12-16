import { getBranchesByName, getCustomers, getFeeds, getRateTable } from '../../lib/masters';
import { getBillByNo, getNextBillNo } from '../actions';
import BillingScreen from './BillingScreen';

export const dynamic = 'force-dynamic';

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ bill?: string }> }) {
  const { bill } = await searchParams;
  const [customers, branches, feeds, nextBillNo, initialBill, rates] = await Promise.all([
    getCustomers(),
    getBranchesByName(),
    getFeeds(),
    getNextBillNo(),
    bill ? getBillByNo(Number(bill)) : Promise.resolve(null),
    getRateTable(),
  ]);
  return <BillingScreen customers={customers} branches={branches} feeds={feeds} nextBillNo={nextBillNo} initialBill={initialBill} rates={rates} />;
}
