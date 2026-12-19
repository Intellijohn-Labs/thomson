import { TallyExportError, assertSettings, type TallySettings } from './tallySettingsDefs';

const r2 = (n: number) => Number((n + Number.EPSILON).toFixed(2));
const ymd = (d: Date | string) => new Date(d).toISOString().slice(0, 10); // dates are stored as UTC midnight, so no day shift

/** Sales.json date: "2022-07-21T00:00:00.0000000Z" */
export const salesDate = (d: Date | string) => `${ymd(d)}T00:00:00.0000000Z`;
/** receipt.json date: "2023-05-01 00:00:00" */
export const receiptDate = (d: Date | string) => `${ymd(d)} 00:00:00`;

/* ------------------------------ Sales ------------------------------ */
export type SalesBill = {
  id: number; billNo: number; date: Date | string;
  totalAmount: number; tcs: number; grandTotal: number;
  customer: { name: string; tallyLedger: string; address: string; place: string; gstin: string;
    pin?: string | null; state?: string | null; country?: string | null };
  items: { name: string; tallyStockItem: string; qty: number; rate: number; amount: number;
    feedItem?: { productCode?: string | null; unit?: string | null; tallyStockItem?: string } | null }[];
};

/** Field order matches samples/Sales.json exactly. GST is always 0 for now (decision: keep as 0). */
export function serializeBillsToTallyJson(bills: SalesBill[], settings: TallySettings) {
  assertSettings('sales', settings);

  const withTcs = bills.filter(b => b.tcs > 0);
  if (withTcs.length) {
    throw new TallyExportError(
      `Export blocked: bill(s) ${withTcs.map(b => b.billNo).join(', ')} have TCS, and the Tally team has not said where TCS goes in Sales.json. Remove TCS from these bills or wait for their answer.`,
      withTcs.map(b => String(b.billNo)));
  }

  return bills.map(b => {
    const state = b.customer.state || '32-KERALA';
    const country = b.customer.country || 'India';
    const items = b.items.filter(i => i.qty > 0).map(i => ({
      productCode: i.feedItem?.productCode || '',
      productName: i.feedItem?.tallyStockItem || i.tallyStockItem || i.name,
      unit: i.feedItem?.unit || 'BAGS',
      quantity: i.qty, price: i.rate, amount: r2(i.amount), discount: 0, taxableAmount: r2(i.amount),
      sgstRate: 0, sgstAmount: 0, cgstRate: 0, cgstAmount: 0, igstRate: 0, igstAmount: 0, cessRate: 0, cessAmount: 0,
      totalAmount: r2(i.amount), serviceLedger: '',
    }));
    const sum = (k: 'amount' | 'taxableAmount' | 'sgstAmount' | 'cgstAmount' | 'igstAmount' | 'cessAmount') =>
      r2(items.reduce((s, i) => s + i[k], 0));

    const amount = sum('amount'), taxableAmount = sum('taxableAmount');
    const sgstAmount = sum('sgstAmount'), cgstAmount = sum('cgstAmount'), igstAmount = sum('igstAmount'), cessAmount = sum('cessAmount');
    const otherCharges = 0, otherDiscounts = 0;
    // bill.tcs is 0 here (blocked above), so this equals grandTotal - totalAmount, the app's rounding.
    const roundOffAmount = Number((b.grandTotal - (b.totalAmount + b.tcs)).toFixed(2));
    const billAmount = r2(taxableAmount + sgstAmount + cgstAmount + igstAmount + cessAmount + otherCharges - otherDiscounts + roundOffAmount);

    // Self-checks: the numbers must reconcile or the bill is not exported.
    if (amount !== r2(items.reduce((s, i) => s + i.amount, 0))) throw new TallyExportError(`Bill ${b.billNo}: amount does not equal the sum of item amounts.`);
    if (amount !== r2(b.totalAmount)) {
      throw new TallyExportError(`Bill ${b.billNo}: item amounts (${amount}) do not add up to the bill's total amount (${r2(b.totalAmount)}). Open and re-save the bill.`);
    }
    if (Math.abs(roundOffAmount) > 0.5 + 0.005) {
      throw new TallyExportError(`Bill ${b.billNo}: round-off ${roundOffAmount} is larger than 0.50, so grand total ${b.grandTotal} does not match the items. Open and re-save the bill.`);
    }
    if (billAmount !== r2(b.grandTotal)) {
      throw new TallyExportError(`Bill ${b.billNo}: billAmount ${billAmount} does not match the bill's grand total ${b.grandTotal}.`);
    }

    return {
      id: b.id,
      invoiceNo: String(b.billNo),
      invoiceDate: salesDate(b.date),
      godown: settings.godown,
      branch: settings.branch,
      buyerLedgerName: b.customer.tallyLedger || b.customer.name,
      buyerName: b.customer.name,
      buyerAddress1: b.customer.address || '',
      buyerAddress2: b.customer.place || '',
      buyerAddress3: '',
      buyerPos: state,
      buyerCountry: country,
      buyerPin: b.customer.pin || '',
      buyerGstin: b.customer.gstin || '',
      deliveryName: '', deliveryAddress1: '', deliveryAddress2: '', deliveryAddress3: '',
      deliveryPos: state, deliveryCountry: country, deliveryPin: '',
      vehicleNo: '0', ewayBillNo: '', irnNo: null, irnAckNo: '0',
      irnAckDate: '0001-01-01T00:00:00.0000000+05:30', representative: null,
      amount, discount: 0, taxableAmount, sgstAmount, cgstAmount, igstAmount, cessAmount,
      otherCharges, otherDiscounts, roundOffAmount, billAmount,
      items,
    };
  });
}

/* ------------------------------ Purchases ------------------------------ */
export type PurchaseRec = {
  id: number; srNo: number; invoiceNo: string; date: Date | string; supplierInvoiceDate?: Date | string | null; remarks?: string | null;
  name: string; place?: string | null; gstin?: string | null;
  items: { product: string; qty: number; rate: number; amount: number }[];
};

/** "Supplier Invoice Date: 2026-12-10" in the remarks (how earlier purchases were noted) */
const noteDate = (remarks?: string | null) => /Supplier Invoice Date:\s*(\d{4}-\d{2}-\d{2})/.exec(remarks ?? '')?.[1] ?? null;

/**
 * Same structure and field order as the Sales JSON, with the buyer fields turned into supplier fields:
 * voucherNo/voucherDate = our purchase number and the day it was entered; supplierInvoiceNo/supplierInvoiceDate = the supplier's own invoice.
 * (Sample sent to the Tally team: sample-purchases-tally.json.) Supplier invoice date: the saved date, else the remarks note, else the entry date.
 * Purchases keep no GST/TCS and no separate grand total, so the bill amount is the item total and round-off is 0.
 */
export function serializePurchasesToTallyJson(purchases: PurchaseRec[], settings: TallySettings) {
  assertSettings('sales', settings); // purchases use the same godown and branch as sales

  return purchases.map(p => {
    const state = '32-KERALA';
    const country = 'India';
    const items = p.items.filter(i => i.qty > 0).map(i => {
      if (Math.abs(i.qty * i.rate - i.amount) > 0.01) throw new TallyExportError(`Purchase ${p.srNo}: ${i.product} amount ${i.amount} is not quantity x rate (${r2(i.qty * i.rate)}). Open and re-save the purchase.`);
      return {
        productCode: '', productName: i.product, unit: 'BAGS',
        quantity: i.qty, price: i.rate, amount: r2(i.amount), discount: 0, taxableAmount: r2(i.amount),
        sgstRate: 0, sgstAmount: 0, cgstRate: 0, cgstAmount: 0, igstRate: 0, igstAmount: 0, cessRate: 0, cessAmount: 0,
        totalAmount: r2(i.amount), serviceLedger: '',
      };
    });
    if (!items.length) throw new TallyExportError(`Purchase ${p.srNo}: no items with a quantity.`);
    const sum = (k: 'amount' | 'taxableAmount' | 'sgstAmount' | 'cgstAmount' | 'igstAmount' | 'cessAmount') =>
      r2(items.reduce((s, i) => s + i[k], 0));

    const amount = sum('amount'), taxableAmount = sum('taxableAmount');
    const sgstAmount = sum('sgstAmount'), cgstAmount = sum('cgstAmount'), igstAmount = sum('igstAmount'), cessAmount = sum('cessAmount');
    const otherCharges = 0, otherDiscounts = 0;
    const roundOffAmount = 0;
    const billAmount = r2(taxableAmount + sgstAmount + cgstAmount + igstAmount + cessAmount + otherCharges - otherDiscounts + roundOffAmount);

    // Self-checks, as for Sales: the numbers must reconcile or the purchase is not exported.
    const itemTotal = r2(p.items.filter(i => i.qty > 0).reduce((s, i) => s + i.amount, 0));
    if (amount !== itemTotal) throw new TallyExportError(`Purchase ${p.srNo}: amount does not equal the sum of item amounts.`);
    if (Math.abs(roundOffAmount) > 0.5 + 0.005) throw new TallyExportError(`Purchase ${p.srNo}: round-off ${roundOffAmount} is larger than 0.50.`);
    if (billAmount !== amount) throw new TallyExportError(`Purchase ${p.srNo}: billAmount ${billAmount} does not match the item total ${amount}.`);

    return {
      id: p.id,
      voucherNo: String(p.srNo),
      voucherDate: salesDate(p.date),
      supplierInvoiceNo: p.invoiceNo || '',
      supplierInvoiceDate: salesDate(p.supplierInvoiceDate ?? noteDate(p.remarks) ?? p.date),
      godown: settings.godown,
      branch: settings.branch,
      supplierLedgerName: p.name,
      supplierName: p.name,
      supplierAddress1: '',
      supplierAddress2: p.place || '',
      supplierAddress3: '',
      supplierPos: state,
      supplierCountry: country,
      supplierPin: '',
      supplierGstin: p.gstin || '',
      deliveryName: '', deliveryAddress1: '', deliveryAddress2: '', deliveryAddress3: '',
      deliveryPos: state, deliveryCountry: country, deliveryPin: '',
      vehicleNo: '0', ewayBillNo: '', irnNo: null, irnAckNo: '0',
      irnAckDate: '0001-01-01T00:00:00.0000000+05:30', representative: null,
      amount, discount: 0, taxableAmount, sgstAmount, cgstAmount, igstAmount, cessAmount,
      otherCharges, otherDiscounts, roundOffAmount, billAmount,
      items,
    };
  });
}

/* ------------------------------ Receipts ------------------------------ */
export type ReceiptRec = {
  voucherNum: string; date: Date | string; voucherType: string; amount: number;
  instrumentNo?: string | null; instrumentDate?: Date | string | null; narration?: string | null; tallyMasterId?: string | null;
  customer: { name: string; tallyLedger: string };
  allocations: { billReference: string; amount: number }[];
};

/** One debit row per voucher, then one credit row per bill reference. Field order matches samples/receipt.json. */
export function serializeReceiptsToTallyJson(receipts: ReceiptRec[], settings: TallySettings) {
  assertSettings('receipt', settings);

  const problems: string[] = [];
  for (const r of receipts) {
    if (!r.allocations.length) { problems.push(`${r.voucherNum}: no bill reference (receipts without a bill are blocked for now)`); continue; }
    if (r.allocations.some(a => !a.billReference.trim())) problems.push(`${r.voucherNum}: an allocation has an empty bill reference`);
    const total = r2(r.allocations.reduce((s, a) => s + a.amount, 0));
    if (total !== r2(r.amount)) problems.push(`${r.voucherNum}: bill allocations (${total}) do not add up to the receipt amount (${r2(r.amount)})`);
  }
  if (problems.length) throw new TallyExportError('Export blocked: ' + problems.join('; '), problems);

  const data = receipts.flatMap(r => {
    const common = {
      tally_integration_id: Number(settings.integrationId),
      date: receiptDate(r.date),
      voucher_num: r.voucherNum,
      vouchertype: r.voucherType,
    };
    const tail = { status: 0, tally_name: settings.tallyName, tally_master_id: r.tallyMasterId ?? null };
    const narration = r.narration?.trim() ? r.narration.trim() : null;
    const total = r2(r.allocations.reduce((s, a) => s + a.amount, 0));
    const ledger = r.customer.tallyLedger || r.customer.name;
    const debit = {
      ...common, ledgername: '', alias: null, debitamt: total, creditamt: null,
      bill_reftype: null, billreference: null, narration,
      bank_instrument_no: r.instrumentNo || null,
      bank_instrument_date: r.instrumentDate ? receiptDate(r.instrumentDate) : null, ...tail,
    };
    const credits = r.allocations.map(a => ({
      ...common, ledgername: ledger, alias: null, debitamt: null, creditamt: r2(a.amount),
      bill_reftype: 'Agst Ref', billreference: a.billReference.trim(), narration,
      bank_instrument_no: null, bank_instrument_date: null, ...tail,
    }));
    const creditTotal = r2(credits.reduce((s, c) => s + c.creditamt, 0));
    if (creditTotal !== debit.debitamt) throw new TallyExportError(`${r.voucherNum}: debit ${debit.debitamt} does not equal credit total ${creditTotal}.`);
    return [debit, ...credits];
  });
  return { data };
}
