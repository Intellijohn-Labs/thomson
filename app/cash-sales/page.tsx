import { getBranchesByName, getCashCustomers, getFeeds, getRateTable } from '../../lib/masters';
import { getBillByNo, getNextBillNo } from '../cash-actions';
import BillingScreen from '../billing/BillingScreen';

export const dynamic = 'force-dynamic';

export default async function CashSalesPage({ searchParams }: { searchParams: Promise<{ bill?: string }> }) {
  const { bill } = await searchParams;
  const [customers, branches, feeds, nextBillNo, initialBill, rates] = await Promise.all([
    getCashCustomers(), getBranchesByName(), getFeeds(), getNextBillNo(), bill ? getBillByNo(Number(bill)) : Promise.resolve(null), getRateTable(),
  ]);
  return <BillingScreen cash customers={customers} branches={branches} feeds={feeds} nextBillNo={nextBillNo} initialBill={initialBill} rates={rates} />;
}
