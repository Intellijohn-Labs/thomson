// Run: npm test   (no database, no network). Compares generated Tally JSON with samples/Sales.json and samples/receipt.json.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { serializeBillsToTallyJson, serializePurchasesToTallyJson, serializeReceiptsToTallyJson, type PurchaseRec, type ReceiptRec, type SalesBill } from '../lib/tally-json';
import { parseAck } from '../lib/tallyAck';
import { TallyExportError, type TallySettings } from '../lib/tallySettingsDefs';

for (const f of ['samples/Sales.json', 'samples/receipt.json']) {
  if (!existsSync(f)) { console.error(`Missing ${f} (the Tally team's sample; it is git-ignored). Copy it into samples/ and run again.`); process.exit(1); }
}
const sampleSales = JSON.parse(readFileSync('samples/Sales.json', 'utf8'));
const sampleReceipt = JSON.parse(readFileSync('samples/receipt.json', 'utf8'));

// Test-only values. The app itself ships with these settings EMPTY.
const S: TallySettings = { integrationId: '7', tallyName: 'TEST TALLY NAME', godown: 'TEST GODOWN', branch: 'TEST BRANCH', salesEndpoint: '', receiptEndpoint: '' };

let passed = 0; const t = (name: string, fn: () => void) => { try { fn(); passed++; console.log('  ok  ' + name); } catch (e: any) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; } };
const kind = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
/** Same keys in the same order, same nesting, same types. null in the sample accepts null or a value; `lenient` keys may differ in type. */
function sameShape(sample: any, ours: any, path: string, lenient: string[] = []) {
  if (sample === null) return; // unknown type in the sample
  if (lenient.includes(path.split('.').pop()!) && (ours === null || kind(ours) === kind(sample))) return;
  assert.equal(kind(ours), kind(sample), `${path}: type ${kind(ours)} vs sample ${kind(sample)}`);
  if (kind(sample) === 'object') {
    assert.deepEqual(Object.keys(ours), Object.keys(sample), `${path}: keys/order differ`);
    for (const k of Object.keys(sample)) sameShape(sample[k], ours[k], `${path}.${k}`, lenient);
  } else if (kind(sample) === 'array' && sample.length) {
    assert.ok(ours.length >= 1, `${path}: empty array`);
    for (const o of ours) sameShape(sample[0], o, `${path}[]`, lenient);
  }
}
const r2 = (n: number) => Number(n.toFixed(2));

const bill = (over: Partial<SalesBill> = {}): SalesBill => ({
  id: 5, billNo: 14737, date: new Date('2026-03-31T00:00:00.000Z'), totalAmount: 210800, tcs: 0, grandTotal: 210800,
  customer: { name: 'ANNA POULTRY FARM', tallyLedger: '', address: 'P.O. THAZHEKKAD', place: 'KOMBODINJAMMAKKAL', gstin: '32AAAAA0000A1Z5', pin: null, state: null, country: null },
  items: [
    { name: 'Pre Starter 50 kg', tallyStockItem: 'PRE STARTER 50 KG', qty: 40, rate: 2150, amount: 86000, feedItem: null },
    { name: 'Starter 50 kg', tallyStockItem: 'STARTER 50 KG', qty: 60, rate: 2080, amount: 124800, feedItem: null },
  ], ...over,
});
const receipt = (over: Partial<ReceiptRec> = {}): ReceiptRec => ({
  voucherNum: 'RCT/00001', date: new Date('2026-12-10T00:00:00.000Z'), voucherType: 'Bank Receipt', amount: 50000,
  instrumentNo: '555666', instrumentDate: new Date('2026-12-09T00:00:00.000Z'), narration: null, customer: { name: 'ANNA POULTRY FARM', tallyLedger: '' },
  allocations: [{ billReference: '14737', amount: 30000 }, { billReference: '14738', amount: 20000 }], ...over,
});
const throwsExport = (fn: () => unknown, re: RegExp) => assert.throws(fn, (e: any) => e instanceof TallyExportError && re.test(e.message));

console.log('Sales');
t('sample itself satisfies amount = sum(items) and billAmount formula', () => {
  for (const b of sampleSales) {
    assert.equal(r2(b.items.reduce((s: number, i: any) => s + i.amount, 0)), b.amount);
    assert.equal(r2(b.taxableAmount + b.sgstAmount + b.cgstAmount + b.igstAmount + b.cessAmount + b.otherCharges - b.otherDiscounts + b.roundOffAmount), b.billAmount);
  }
});
const out = serializeBillsToTallyJson([bill(), bill({ id: 6, billNo: 14738 })], S);
t('top level is an array, one object per bill', () => { assert.ok(Array.isArray(out)); assert.equal(out.length, 2); });
t('bill object has the same keys, order, types as the sample', () => sameShape(sampleSales[0], out[0], 'bill'));
t('item objects have the same keys, order, types as the sample', () => sameShape(sampleSales[0].items[0], out[0].items[0], 'item'));
t('invoiceDate / irnAckDate formats', () => {
  assert.match(out[0].invoiceDate, /^\d{4}-\d{2}-\d{2}T00:00:00\.0000000Z$/);
  assert.equal(out[0].irnAckDate, sampleSales[0].irnAckDate);
});
t('bill date does not shift a day (2026-03-31 stays 2026-03-31)', () => assert.equal(out[0].invoiceDate, '2026-03-31T00:00:00.0000000Z'));
t('amount = sum of item amounts', () => assert.equal(out[0].amount, r2(out[0].items.reduce((s, i) => s + i.amount, 0))));
t('billAmount = taxable + taxes + cess + otherCharges - otherDiscounts + roundOff', () => {
  const o = out[0]; assert.equal(o.billAmount, r2(o.taxableAmount + o.sgstAmount + o.cgstAmount + o.igstAmount + o.cessAmount + o.otherCharges - o.otherDiscounts + o.roundOffAmount));
});
t('rounding bill: grandTotal 210800 from 210799.6 -> roundOff 0.4, billAmount 210800', () => {
  const o = serializeBillsToTallyJson([bill({ totalAmount: 210799.6, grandTotal: 210800, items: [{ name: 'x', tallyStockItem: 'X', qty: 1, rate: 210799.6, amount: 210799.6, feedItem: null }] })], S)[0];
  assert.equal(o.roundOffAmount, 0.4); assert.equal(o.billAmount, 210800);
});
t('godown / branch come from settings', () => { assert.equal(out[0].godown, 'TEST GODOWN'); assert.equal(out[0].branch, 'TEST BRANCH'); });
t('GST is 0', () => assert.ok(out[0].items.every(i => i.sgstRate + i.cgstRate + i.igstRate + i.sgstAmount + i.cgstAmount + i.igstAmount === 0)));
t('bill with TCS blocks the export and names the bill', () => throwsExport(() => serializeBillsToTallyJson([bill(), bill({ billNo: 14740, tcs: 210.8, grandTotal: 211011 })], S), /14740.*TCS/));
t('missing godown/branch blocks export', () => throwsExport(() => serializeBillsToTallyJson([bill()], { ...S, godown: '', branch: '' }), /Godown, Branch/));
t('grand total far from the items (round-off > 0.50) blocks export', () => throwsExport(() => serializeBillsToTallyJson([bill({ grandTotal: 999 })], S), /round-off/));
t('items that do not add up to the bill total block export', () => throwsExport(() => serializeBillsToTallyJson([bill({ totalAmount: 100000, grandTotal: 100000 })], S), /do not add up/));

console.log('Receipt');
const rc = serializeReceiptsToTallyJson([receipt()], S);
t('top level is {"data": [...]}', () => { assert.deepEqual(Object.keys(rc), ['data']); assert.ok(Array.isArray(rc.data)); });
t('every row has the same keys, order, types as the sample rows', () => {
  rc.data.forEach((row, i) => sameShape(sampleReceipt.data[Math.min(i, 1)], row, `row${i}`, ['alias']));
});
t('one debit row first, then one credit row per bill reference (1 + 2 rows)', () => {
  assert.equal(rc.data.length, 3);
  assert.ok(rc.data[0].debitamt !== null && rc.data[0].creditamt === null);
  assert.ok(rc.data.slice(1).every(r => r.creditamt !== null && r.debitamt === null && r.bill_reftype === 'Agst Ref'));
  assert.deepEqual(rc.data.slice(1).map(r => r.billreference), ['14737', '14738']);
});
t('debit row: empty ledgername, instrument no/date; alias null', () => {
  assert.equal(rc.data[0].ledgername, ''); assert.equal(rc.data[0].bank_instrument_no, '555666');
  assert.equal(rc.data[0].bank_instrument_date, '2026-12-09 00:00:00'); assert.ok(rc.data.every(r => r.alias === null));
});
t('all rows share voucher_num, date, tally_integration_id; debit total = credit total', () => {
  for (const k of ['voucher_num', 'date', 'tally_integration_id'] as const) assert.equal(new Set(rc.data.map(r => r[k])).size, 1, k);
  assert.equal(rc.data[0].debitamt, r2(rc.data.slice(1).reduce((s, r) => s + (r.creditamt ?? 0), 0)));
});
t('date format "YYYY-MM-DD 00:00:00"; integration id is a number from settings', () => {
  assert.match(rc.data[0].date, /^\d{4}-\d{2}-\d{2} 00:00:00$/); assert.equal(rc.data[0].tally_integration_id, 7); assert.equal(rc.data[0].tally_name, 'TEST TALLY NAME');
});
t('narration: typed text on rows, null when empty', () => {
  assert.ok(rc.data.every(r => r.narration === null));
  assert.ok(serializeReceiptsToTallyJson([receipt({ narration: 'Cheque 555666' })], S).data.every(r => r.narration === 'Cheque 555666'));
});
t('receipt without a bill reference is blocked', () => throwsExport(() => serializeReceiptsToTallyJson([receipt({ allocations: [] })], S), /RCT\/00001.*no bill reference/));
t('allocations that do not add up to the amount are blocked', () => throwsExport(() => serializeReceiptsToTallyJson([receipt({ amount: 50001 })], S), /do not add up/));
t('missing integration id / tally name blocks export', () => throwsExport(() => serializeReceiptsToTallyJson([receipt()], { ...S, integrationId: '', tallyName: '' }), /Integration ID, Tally name/));
t('non-numeric integration id blocks export', () => throwsExport(() => serializeReceiptsToTallyJson([receipt()], { ...S, integrationId: 'abc' }), /must be a number/));

console.log('API key');
import { checkApiKey } from '../lib/apiKey';
const hdr = (h: Record<string, string>) => (k: string) => h[k] ?? null;
t('no TALLY_API_KEY configured -> 503', () => assert.deepEqual(checkApiKey(hdr({}), null, undefined), { ok: false, status: 503, error: 'TALLY_API_KEY is not configured on the server.' }));
t('empty TALLY_API_KEY -> 503, even if a key is sent', () => assert.equal((checkApiKey(hdr({ 'x-api-key': '' }), '', '') as any).status, 503));
t('missing key -> 401', () => assert.equal((checkApiKey(hdr({}), null, 'k1') as any).status, 401));
t('wrong key -> 401 (bearer, header, query)', () => {
  assert.equal((checkApiKey(hdr({ authorization: 'Bearer nope' }), null, 'k1') as any).status, 401);
  assert.equal((checkApiKey(hdr({ 'x-api-key': 'nope' }), null, 'k1') as any).status, 401);
  assert.equal((checkApiKey(hdr({}), 'nope', 'k1') as any).status, 401);
});
t('right key accepted as Bearer, x-api-key or ?api_key', () => {
  assert.equal(checkApiKey(hdr({ authorization: 'Bearer k1' }), null, 'k1').ok, true);
  assert.equal(checkApiKey(hdr({ authorization: 'bearer k1' }), null, 'k1').ok, true);
  assert.equal(checkApiKey(hdr({ 'x-api-key': 'k1' }), null, 'k1').ok, true);
  assert.equal(checkApiKey(hdr({}), 'k1', 'k1').ok, true);
});
t('a key that is only a prefix of the real one is refused', () => assert.equal((checkApiKey(hdr({ 'x-api-key': 'k' }), null, 'k1') as any).status, 401));

// ---- Tally "Response" acknowledgement (what Tally sends back to POST /api/tally/ack) ----
const teamAck = { Response: [{ ids: 1, type: 'sales', tallyMasterIds: 'ID:13424' }, { ids: 2, type: 'sales', tallyMasterIds: 'ID:13425' }, { ids: 3, type: 'sales', tallyMasterIds: 'ID:13426' }] };
t('ack: the Tally team Response format is read (ids, type, tallyMasterIds kept as sent)', () => {
  const r = parseAck(teamAck) as any;
  assert.equal(r.ok, true); assert.equal(r.format, 'Response'); assert.equal(r.groups.length, 3);
  assert.deepEqual(r.groups.map((g: any) => [g.type, g.ids, g.masters]), [['sales', [1], { '1': 'ID:13424' }], ['sales', [2], { '2': 'ID:13425' }], ['sales', [3], { '3': 'ID:13426' }]]);
});
t('ack: Response entries may mix sales and receipts, and "receipt" is accepted', () => {
  const r = parseAck({ Response: [{ ids: 4, type: 'sales', tallyMasterIds: 'ID:1' }, { ids: '5', type: 'receipt', tallyMasterIds: 'ID:2' }] }) as any;
  assert.deepEqual(r.groups.map((g: any) => [g.type, g.ids]), [['sales', [4]], ['receipts', [5]]]);
});
t('ack: bad Response entries get a clear error', () => {
  for (const bad of [{ Response: [] }, { Response: 'x' }, { Response: [{ ids: 1, type: 'invoice', tallyMasterIds: 'ID:1' }] }, { Response: [{ ids: 'a', type: 'sales' }] }, { Response: [{ ids: [1, 2], type: 'sales', tallyMasterIds: 'ID:1' }] }, null, []])
    assert.equal((parseAck(bad) as any).ok, false, JSON.stringify(bad));
});
t('ack: the earlier format still works', () => {
  const r = parseAck({ type: 'sales', ids: [1, 2], billNos: [14737], tallyMasterIds: { '1': 'ID:9', '14737': 'ID:8' } }) as any;
  assert.equal(r.format, 'legacy'); assert.deepEqual(r.groups[0].ids, [1, 2]); assert.deepEqual(r.groups[0].nums, [14737]); assert.deepEqual(r.groups[0].masters, { '1': 'ID:9', '14737': 'ID:8' });
  assert.equal((parseAck({ type: 'receipts' }) as any).ok, false);
});

// ---- Purchases: Tally JSON (same structure as Sales, supplier fields) and the "purchase" acknowledgement ----
const pur = (over: Partial<PurchaseRec> = {}): PurchaseRec => ({
  id: 7, srNo: 3, invoiceNo: 'INV/2026/0403', date: '2026-12-11', supplierInvoiceDate: '2026-12-09', remarks: '', name: 'TEST-TALLY FEED MILLS 3', place: 'Ernakulam', gstin: '32CDEFG3456H1Z7',
  items: [{ product: 'Starter', qty: 35, rate: 2080, amount: 72800 }, { product: 'Finisher', qty: 45, rate: 2020, amount: 90900 }, { product: 'Pre Starter', qty: 0, rate: 0, amount: 0 }], ...over });
t('purchase JSON: same structure and field order as Sales, with supplier fields', () => {
  const sale = serializeBillsToTallyJson([{ id: 1, billNo: 1, date: '2026-12-11', totalAmount: 100, tcs: 0, grandTotal: 100,
    customer: { name: 'C', tallyLedger: '', address: '', place: '', gstin: '' }, items: [{ name: 'Starter', tallyStockItem: '', qty: 1, rate: 100, amount: 100 }] }], S)[0] as any;
  const p = serializePurchasesToTallyJson([pur()], S)[0] as any;
  const rename: Record<string, string> = { invoiceNo: 'voucherNo', invoiceDate: 'voucherDate', buyerLedgerName: 'supplierLedgerName', buyerName: 'supplierName',
    buyerAddress1: 'supplierAddress1', buyerAddress2: 'supplierAddress2', buyerAddress3: 'supplierAddress3', buyerPos: 'supplierPos', buyerCountry: 'supplierCountry', buyerPin: 'supplierPin', buyerGstin: 'supplierGstin' };
  const want: string[] = [];
  for (const k of Object.keys(sale)) { want.push(rename[k] ?? k); if (k === 'invoiceDate') want.push('supplierInvoiceNo', 'supplierInvoiceDate'); }
  assert.deepEqual(Object.keys(p), want);
  assert.deepEqual(Object.keys(p.items[0]), Object.keys(sale.items[0]));
});
t('purchase JSON: values (voucher no/date, supplier invoice no/date, godown, branch, totals, zero-quantity rows dropped)', () => {
  const p = serializePurchasesToTallyJson([pur()], S)[0] as any;
  assert.equal(p.id, 7); assert.equal(p.voucherNo, '3'); assert.equal(p.voucherDate, '2026-12-11T00:00:00.0000000Z');
  assert.equal(p.supplierInvoiceNo, 'INV/2026/0403'); assert.equal(p.supplierInvoiceDate, '2026-12-09T00:00:00.0000000Z');
  assert.equal(p.godown, S.godown); assert.equal(p.branch, S.branch);
  assert.equal(p.supplierName, 'TEST-TALLY FEED MILLS 3'); assert.equal(p.supplierAddress2, 'Ernakulam'); assert.equal(p.supplierGstin, '32CDEFG3456H1Z7');
  assert.equal(p.items.length, 2); assert.equal(p.amount, 163700); assert.equal(p.taxableAmount, 163700); assert.equal(p.roundOffAmount, 0); assert.equal(p.billAmount, 163700);
  assert.equal(p.items[0].productName, 'Starter'); assert.equal(p.items[0].unit, 'BAGS'); assert.equal(p.items[0].quantity, 35); assert.equal(p.items[0].price, 2080);
});
t('purchase JSON: supplier invoice date falls back to the remarks note, then to the entry date', () => {
  const a = serializePurchasesToTallyJson([pur({ supplierInvoiceDate: null, remarks: 'Supplier Invoice Date: 2026-12-05' })], S)[0] as any;
  const b = serializePurchasesToTallyJson([pur({ supplierInvoiceDate: null, remarks: '' })], S)[0] as any;
  assert.equal(a.supplierInvoiceDate, '2026-12-05T00:00:00.0000000Z'); assert.equal(b.supplierInvoiceDate, '2026-12-11T00:00:00.0000000Z');
});
t('purchase JSON: self-checks block a wrong amount, an empty purchase and missing Tally settings', () => {
  assert.throws(() => serializePurchasesToTallyJson([pur({ items: [{ product: 'Starter', qty: 10, rate: 2000, amount: 19000 }] })], S), TallyExportError);
  assert.throws(() => serializePurchasesToTallyJson([pur({ items: [{ product: 'Starter', qty: 0, rate: 0, amount: 0 }] })], S), TallyExportError);
  assert.throws(() => serializePurchasesToTallyJson([pur()], { ...S, godown: '' }), TallyExportError);
});
t('ack: "purchase" and "purchases" in the Response format, with ID:14501 kept as sent', () => {
  const r = parseAck({ Response: [{ ids: 1, type: 'purchase', tallyMasterIds: 'ID:14501' }, { ids: 2, type: 'purchases', tallyMasterIds: 'ID:14502' }] }) as any;
  assert.equal(r.ok, true); assert.deepEqual(r.groups.map((g: any) => [g.type, g.ids, g.masters]), [['purchase', [1], { '1': 'ID:14501' }], ['purchase', [2], { '2': 'ID:14502' }]]);
});
t('ack: purchase in the earlier format (ids or voucherNos)', () => {
  const r = parseAck({ type: 'purchase', ids: [4], voucherNos: [9], tallyMasterIds: { '4': 'ID:5' } }) as any;
  assert.equal(r.groups[0].type, 'purchase'); assert.deepEqual(r.groups[0].ids, [4]); assert.deepEqual(r.groups[0].nums, [9]);
  assert.equal((parseAck({ type: 'purchase' }) as any).error, 'Send ids or voucherNos.');
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
