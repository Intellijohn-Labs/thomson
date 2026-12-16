import { db } from '../../lib/db';
import RatesClient from './RatesClient';

export const dynamic = 'force-dynamic';

export default async function RatesPage() {
  const [feeds, rates, log] = await Promise.all([
    db.feedItem.findMany({ orderBy: { sortOrder: 'asc' } }),
    db.itemRate.findMany(),
    db.rateLog.findMany({ orderBy: { changedAt: 'desc' }, take: 100 }),
  ]);
  return <RatesClient
    items={feeds.map(f => ({ id: f.id, name: f.name, rate: f.rate, bagWeight: f.bagWeight, sortOrder: f.sortOrder, active: f.active, tallyStockItem: f.tallyStockItem, productCode: f.productCode ?? '' }))}
    rates={rates.map(r => ({ feedItemId: r.feedItemId, date: r.date.toISOString().slice(0, 10), rate: r.rate }))}
    log={log.map(l => ({ id: l.id, item: l.itemName, forDate: l.forDate.toISOString().slice(0, 10), oldRate: l.oldRate, newRate: l.newRate, at: l.changedAt.toISOString(), by: l.changedBy }))} />;
}
