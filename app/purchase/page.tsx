import { getSuppliers } from '../../lib/masters';
import { getNextSrNo, getStockAndOpening } from '../purchase-actions';
import PurchaseScreen from './PurchaseScreen';

export const dynamic = 'force-dynamic';

export default async function PurchasePage() {
  const [suppliers, nextSrNo, { stock, opening }] = await Promise.all([
    getSuppliers(), getNextSrNo(), getStockAndOpening(),
  ]);
  return <PurchaseScreen suppliers={suppliers} nextSrNo={nextSrNo} stock={stock} opening={opening} />;
}
