import { db } from '../../lib/db';
import { toInputDate } from '../../lib/format';
import ReceiptsClient from './ReceiptsClient';

export const dynamic = 'force-dynamic';

export default async function ReceiptsPage() {
  const [receipts, customers, bills] = await Promise.all([
    db.receipt.findMany({ orderBy: { id: 'desc' }, take: 300, include: { customer: { select: { name: true } } } }),
    db.customer.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    db.bill.findMany({ orderBy: { billNo: 'desc' }, take: 500, select: { billNo: true, customerId: true, grandTotal: true } }),
  ]);
  return (
    <ReceiptsClient customers={customers} bills={bills}
      receipts={receipts.map(r => ({
        id: r.id, voucherNum: r.voucherNum, date: toInputDate(r.date), voucherType: r.voucherType, bankLedger: r.bankLedger,
        customer: r.customer.name, amount: r.amount, billReference: r.billReference ?? '', instrumentNo: r.instrumentNo ?? '',
        tallyStatus: r.tallyStatus,
      }))} />
  );
}
