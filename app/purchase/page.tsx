import { db } from '../../lib/db';
import { getNextSrNo, getOpeningStock, getStock } from '../purchase-actions';
import PurchaseScreen from './PurchaseScreen';

export const dynamic = 'force-dynamic';

export default async function PurchasePage() {
  const [suppliers, nextSrNo, stock, opening] = await Promise.all([
    db.supplier.findMany({ orderBy: { name: 'asc' } }), getNextSrNo(), getStock(), getOpeningStock(),
  ]);
  return <PurchaseScreen suppliers={suppliers} nextSrNo={nextSrNo} stock={stock} opening={opening} />;
}
