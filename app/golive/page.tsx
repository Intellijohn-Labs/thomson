import { db } from '../../lib/db';
import { getCompany, HEADING_KEYS } from '../../lib/agency';
import { loadTallySettings } from '../../lib/tallySettings';
import { missingSettings } from '../../lib/tallySettingsDefs';
import { cachedUserNames } from '../../lib/password';
import { getStarts } from '../../lib/numbers';
import { highestUsed } from '../golive-actions';
import GoLive, { type Check } from './GoLive';

export const dynamic = 'force-dynamic';
const ist = (d: Date) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10); // today in India

export default async function GoLivePage() {
  const today = ist(new Date());
  const [co, tally, starts, hi, feeds, rates, customers, backupRow, headRows, accounts, waitBills, waitReceipts, waitPurchases] = await Promise.all([
    getCompany(), loadTallySettings(), getStarts(), highestUsed(),
    db.feedItem.findMany({ where: { active: true } }), db.itemRate.findMany(), db.customer.count({ where: { kind: 'credit' } }),
    db.setting.findUnique({ where: { key: 'lastBackupAt' } }),
    db.setting.findMany({ where: { key: { in: HEADING_KEYS.map(k => `agency.${k}`) } } }), cachedUserNames(),
    db.bill.count({ where: { tallyStatus: 'Pending' } }), db.receipt.count({ where: { tallyStatus: 'Pending' } }), db.purchase.count({ where: { tallyStatus: 'Pending' } }),
  ]);
  const checks: Check[] = [];
  const hasAddr = headRows.some(r => r.key === 'agency.address' && r.value.trim());
  checks.push({ label: 'Agency name and address', level: co.fromTally && hasAddr ? 'green' : co.fromTally || hasAddr ? 'amber' : 'red',
    detail: co.fromTally && hasAddr ? co.name : 'Set the Tally name and the printed heading in Tally Settings (File > Agency Address shows what is used now).', fix: '/admin?tab=tally' });
  const allEmpty = Object.values(tally).every(v => !v.trim());
  const miss = [...new Set([...missingSettings('sales', tally), ...missingSettings('receipt', tally)])];
  checks.push({ label: 'Tally Settings', level: allEmpty || miss.length ? 'amber' : 'green',
    detail: allEmpty ? 'Tally not connected yet (this is fine until you start sending to Tally).' : miss.length ? `Missing: ${miss.join(', ')}` : 'All values entered.', fix: '/admin?tab=tally' });
  const todayRate = (id: number) => rates.some(r => r.feedItemId === id && r.date.toISOString().slice(0, 10) === today);
  const noRate = feeds.filter(f => !(f.rate > 0) && !rates.some(r => r.feedItemId === f.id && r.rate > 0));
  const all = feeds.length > 0 && feeds.every(f => todayRate(f.id));
  checks.push({ label: "Rates entered for today", level: noRate.length ? 'red' : all ? 'green' : 'amber',
    detail: noRate.length ? `No rate for: ${noRate.map(f => f.name).join(', ')}` : all ? "Every active item has today's rate." : "Bills use the earlier rates. Open Rates and save today's rates.", fix: '/rates' });
  const noWeight = feeds.filter(f => !(f.bagWeight > 0));
  checks.push({ label: 'Bag weights set', level: noWeight.length || !feeds.length ? 'red' : 'green', detail: noWeight.length ? `Missing: ${noWeight.map(f => f.name).join(', ')}` : `${feeds.length} items`, fix: '/rates' });
  const anyStart = Object.values(starts).some(v => v > 0);
  checks.push({ label: 'Starting numbers set', level: anyStart ? 'green' : 'amber', detail: anyStart ? 'Numbering continues from your old software.' : 'Numbering starts from the built-in numbers. Set them on this page if you are moving from old software.' });
  checks.push({ label: 'Login enabled', level: accounts.length ? 'green' : 'red', detail: accounts.length ? `Login is on. ${accounts.length} account(s): ${accounts.join(', ')}.` : 'No account exists yet, so nobody can sign in. Open the login page and use Create Account.', fix: '/login' });
  const b = backupRow?.value ?? '';
  const waitAll = waitBills + waitReceipts + waitPurchases;
  checks.push({ label: 'Waiting for Tally', level: waitAll ? 'amber' : 'green',
    detail: waitAll ? `Not yet sent: ${waitBills} bills, ${waitReceipts} receipts, ${waitPurchases} purchases. Tally takes them when it pulls.` : 'Everything has been sent to Tally.' });
  checks.push({ label: 'Backup done today', level: b && ist(new Date(b)) === today ? 'green' : b ? 'amber' : 'red',
    detail: b ? `Last backup: ${new Date(b).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata' })}` : 'No backup has been downloaded yet. Use File > Backup.', fix: '/api/backup', download: true });
  checks.push({ label: 'Customers', level: customers > 0 ? 'green' : 'red', detail: `${customers} credit customers`, fix: customers > 0 ? undefined : '/import' });
  return <GoLive checks={checks} starts={starts} hi={hi} />;
}
