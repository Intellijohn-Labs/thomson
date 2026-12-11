import { TALLY_JSON } from './company';

const r2 = (n: number) => Number((n + Number.EPSILON).toFixed(2));
const ymd = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

/** Sales.json date format: "2022-07-21T00:00:00.0000000Z" */
export const salesDate = (d: Date | string) => `${ymd(d)}T00:00:00.0000000Z`;
/** receipt.json date format: "2023-05-01 00:00:00" */
export const receiptDate = (d: Date | string) => `${ymd(d)} 00:00:00`;

/* ------------------------------ Sales ------------------------------ */
export type SalesBill = {
  id: number; billNo: number; date: Date | string;
  totalAmount: number; tcs: number; grandTotal: number;
  customer: { name: string; tallyLedger: string; address: string; place: string; gstin: string;
    pin?: string | null; state?: string | null; country?: string | null };
  items: { name: string; tallyStockItem: string; qty: number; rate: number; amount: number;
    feedItem?: { productCode?: string | null; unit?: string | null; gstRate?: number | null; tallyStockItem?: string; name?: string } | null }[];
};

export type TallySalesItem = {
  productCode: string; productName: string; unit: string; quantity: number; price: number; amount: number;
  discount: number; taxableAmount: number; sgstRate: number; sgstAmount: number; cgstRate: number; cgstAmount: number;
  igstRate: number; igstAmount: number; cessRate: number; cessAmount: number; totalAmount: number; serviceLedger: string;
};

export function serializeBillsToTallyJson(bills: SalesBill[]) {
  return bills.map(b => {
    const state = b.customer.state || '32-KERALA';
    const intraState = state.startsWith('32'); // Kerala = SGST+CGST, otherwise IGST
    const country = b.customer.country || 'India';

    const items: TallySalesItem[] = b.items.filter(i => i.qty > 0).map(i => {
      const gst = i.feedItem?.gstRate ?? 0;
      const gstAmt = r2((i.amount * gst) / 100);
      const half = r2(gstAmt / 2);
      return {
        productCode: i.feedItem?.productCode || '',
        productName: i.feedItem?.tallyStockItem || i.tallyStockItem || i.name,
        unit: i.feedItem?.unit || 'BAGS',
        quantity: i.qty, price: i.rate, amount: r2(i.amount), discount: 0, taxableAmount: r2(i.amount),
        sgstRate: intraState ? gst / 2 : 0, sgstAmount: intraState ? half : 0,
        cgstRate: intraState ? gst / 2 : 0, cgstAmount: intraState ? half : 0,
        igstRate: intraState ? 0 : gst, igstAmount: intraState ? 0 : gstAmt,
        cessRate: 0, cessAmount: 0, totalAmount: r2(i.amount + (intraState ? half * 2 : gstAmt)), serviceLedger: '',
      };
    });

    const tcsAsLine = TALLY_JSON.tcsMode === 'serviceLedger' && b.tcs > 0;
    if (tcsAsLine) {
      items.push({
        productCode: TALLY_JSON.tcsProductCode, productName: TALLY_JSON.tcsProductName, unit: 'OTH',
        quantity: 0, price: 0, amount: r2(b.tcs), discount: 0, taxableAmount: r2(b.tcs),
        sgstRate: 0, sgstAmount: 0, cgstRate: 0, cgstAmount: 0, igstRate: 0, igstAmount: 0, cessRate: 0, cessAmount: 0,
        totalAmount: r2(b.tcs), serviceLedger: TALLY_JSON.tcsLedger,
      });
    }

    const sum = (k: keyof TallySalesItem) => r2(items.reduce((s, i) => s + (i[k] as number), 0));
    const amount = sum('amount');
    const taxableAmount = sum('taxableAmount');
    const sgstAmount = sum('sgstAmount'), cgstAmount = sum('cgstAmount'), igstAmount = sum('igstAmount');
    const otherCharges = tcsAsLine ? 0 : r2(b.tcs);
    // Gross = what the invoice adds up to; with 0% GST this equals totalAmount + tcs, so
    // roundOffAmount = grandTotal - (totalAmount + tcs) exactly as specified.
    const gross = r2(amount + sgstAmount + cgstAmount + igstAmount + otherCharges);
    const billAmount = sgstAmount + cgstAmount + igstAmount > 0 ? Math.round(gross) : b.grandTotal;
    const roundOffAmount = Number((billAmount - gross).toFixed(2));

    return {
      id: b.id,
      invoiceNo: String(b.billNo),
      invoiceDate: salesDate(b.date),
      godown: TALLY_JSON.godown,
      branch: TALLY_JSON.branch,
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
      amount, discount: 0, taxableAmount, sgstAmount, cgstAmount, igstAmount, cessAmount: 0,
      otherCharges, otherDiscounts: 0, roundOffAmount, billAmount,
      items,
    };
  });
}

/* ------------------------------ Receipts ------------------------------ */
export type ReceiptRec = {
  voucherNum: string; date: Date | string; voucherType: string; bankLedger: string; amount: number;
  billReference?: string | null; instrumentNo?: string | null; instrumentDate?: Date | string | null;
  narration?: string | null; tallyMasterId?: string | null;
  customer: { name: string; tallyLedger: string };
};

export function serializeReceiptsToTallyJson(receipts: ReceiptRec[]) {
  const data = receipts.flatMap(r => {
    const common = {
      tally_integration_id: TALLY_JSON.integrationId,
      date: receiptDate(r.date),
      voucher_num: r.voucherNum,
      vouchertype: r.voucherType,
    };
    const tail = { status: 0, tally_name: TALLY_JSON.companyName, tally_master_id: r.tallyMasterId ?? null };
    return [
      { // Row 1: bank / cash account (debit)
        ...common, ledgername: r.bankLedger, alias: null, debitamt: r2(r.amount), creditamt: null,
        bill_reftype: null, billreference: null, narration: r.narration || null,
        bank_instrument_no: r.instrumentNo || null,
        bank_instrument_date: r.instrumentDate ? receiptDate(r.instrumentDate) : null, ...tail,
      },
      { // Row 2: customer (credit), against the bill reference
        ...common, ledgername: r.customer.tallyLedger || r.customer.name, alias: null, debitamt: null, creditamt: r2(r.amount),
        bill_reftype: r.billReference ? 'Agst Ref' : 'On Account', billreference: r.billReference || null,
        narration: r.narration || null, bank_instrument_no: null, bank_instrument_date: null, ...tail,
      },
    ];
  });
  return { data };
}
