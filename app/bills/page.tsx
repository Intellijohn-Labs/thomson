import { db } from '../../lib/db';
import BillsTable from './BillsTable';
import { ALL_STATUSES } from '../../lib/tallyStatus';

export const dynamic = 'force-dynamic';

export default async function BillsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const where: any = {};
  if (q) {
    const no = Number(q);
    where.OR = [
      ...(Number.isInteger(no) ? [{ billNo: no }] : []),
      { customer: { name: { contains: q, mode: 'insensitive' as const } } },
      { branches: { some: { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { code: { contains: q } }] } } },
    ];
  }
  if (sp.from || sp.to) where.date = {
    ...(sp.from ? { gte: new Date(sp.from + 'T00:00:00Z') } : {}),
    ...(sp.to ? { lte: new Date(sp.to + 'T00:00:00Z') } : {}),
  };
  if (sp.status && (ALL_STATUSES as readonly string[]).includes(sp.status)) where.tallyStatus = sp.status;

  const bills = await db.bill.findMany({
    where, orderBy: { billNo: 'desc' }, take: 500,
    include: { customer: { select: { name: true } }, branches: { select: { name: true, code: true } } },
  });
  return (
    <BillsTable
      initial={{ q, from: sp.from ?? '', to: sp.to ?? '', status: sp.status ?? '' }}
      bills={bills.map(b => ({
        id: b.id, billNo: b.billNo, date: b.date.toISOString().slice(0, 10), customer: b.customer.name,
        branches: b.branches.map(x => `${x.code} ${x.name}`).join(', '),
        totalQty: b.totalQty, grandTotal: b.grandTotal, tallyStatus: b.tallyStatus,
      }))}
    />
  );
}
