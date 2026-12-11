import { TALLY } from './company';
import { r2 } from './format';

export type TallyMode = 'sale' | 'purchase' | 'transfer';

export type TallyBill = {
  id?: number;
  billNo: number; date: Date | string; remarks: string;
  totalAmount: number; tcs: number; grandTotal: number;
  customer: { name: string; tallyLedger: string; address: string; place: string; gstin: string };
  items: { name: string; tallyStockItem: string; qty: number; rate: number; amount: number }[];
  branches: { code: string; name: string; tallyLedger: string; qty: number }[];
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const tdate = (d: Date | string) => new Date(d).toISOString().slice(0, 10).replace(/-/g, '');
const amt = (n: number) => r2(n).toFixed(2);

function narration(b: TallyBill) {
  const br = b.branches.filter(x => x.qty > 0).map(x => `${x.tallyLedger || x.name}-${x.qty}`).join(', ');
  return [b.remarks, br && `Branches: ${br}`].filter(Boolean).join(' | ');
}

function voucher(b: TallyBill, mode: TallyMode): string {
  const party = b.customer.tallyLedger || b.customer.name;
  const date = tdate(b.date);
  const items = b.items.filter(i => i.qty > 0);

  if (mode === 'transfer') {
    // Stock Journal: issue stock from the main godown to a godown named after the customer.
    const out = items.map(i => `
        <INVENTORYENTRIESOUT.LIST>
          <STOCKITEMNAME>${esc(i.tallyStockItem || i.name)}</STOCKITEMNAME>
          <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
          <RATE>${amt(i.rate)}/${TALLY.unit}</RATE>
          <AMOUNT>-${amt(i.amount)}</AMOUNT>
          <ACTUALQTY> ${i.qty} ${TALLY.unit}</ACTUALQTY><BILLEDQTY> ${i.qty} ${TALLY.unit}</BILLEDQTY>
          <BATCHALLOCATIONS.LIST><GODOWNNAME>${esc(TALLY.godown)}</GODOWNNAME><BATCHNAME>Primary Batch</BATCHNAME>
            <AMOUNT>-${amt(i.amount)}</AMOUNT><ACTUALQTY> ${i.qty} ${TALLY.unit}</ACTUALQTY><BILLEDQTY> ${i.qty} ${TALLY.unit}</BILLEDQTY></BATCHALLOCATIONS.LIST>
        </INVENTORYENTRIESOUT.LIST>
        <INVENTORYENTRIESIN.LIST>
          <STOCKITEMNAME>${esc(i.tallyStockItem || i.name)}</STOCKITEMNAME>
          <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
          <RATE>${amt(i.rate)}/${TALLY.unit}</RATE>
          <AMOUNT>${amt(i.amount)}</AMOUNT>
          <ACTUALQTY> ${i.qty} ${TALLY.unit}</ACTUALQTY><BILLEDQTY> ${i.qty} ${TALLY.unit}</BILLEDQTY>
          <BATCHALLOCATIONS.LIST><GODOWNNAME>${esc(party)}</GODOWNNAME><BATCHNAME>Primary Batch</BATCHNAME>
            <AMOUNT>${amt(i.amount)}</AMOUNT><ACTUALQTY> ${i.qty} ${TALLY.unit}</ACTUALQTY><BILLEDQTY> ${i.qty} ${TALLY.unit}</BILLEDQTY></BATCHALLOCATIONS.LIST>
        </INVENTORYENTRIESIN.LIST>`).join('');
    return `
      <VOUCHER VCHTYPE="${TALLY.transferVoucherType}" ACTION="Create" OBJVIEW="Consumption Voucher View">
        <DATE>${date}</DATE>
        <VOUCHERTYPENAME>${TALLY.transferVoucherType}</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${b.billNo}</VOUCHERNUMBER>
        <NARRATION>${esc(narration(b))}</NARRATION>${out}
      </VOUCHER>`;
  }

  const isSale = mode === 'sale';
  const vtype = isSale ? TALLY.saleVoucherType : TALLY.purchaseVoucherType;
  const mainLedger = isSale ? TALLY.salesLedger : TALLY.purchaseLedger;
  // Tally sign convention: debit side is negative (ISDEEMEDPOSITIVE=Yes), credit side positive.
  const partySign = isSale ? '-' : '';
  const otherSign = isSale ? '' : '-';
  const partyDeemed = isSale ? 'Yes' : 'No';
  const otherDeemed = isSale ? 'No' : 'Yes';

  const inv = items.map(i => `
        <ALLINVENTORYENTRIES.LIST>
          <STOCKITEMNAME>${esc(i.tallyStockItem || i.name)}</STOCKITEMNAME>
          <ISDEEMEDPOSITIVE>${otherDeemed}</ISDEEMEDPOSITIVE>
          <RATE>${amt(i.rate)}/${TALLY.unit}</RATE>
          <AMOUNT>${otherSign}${amt(i.amount)}</AMOUNT>
          <ACTUALQTY> ${i.qty} ${TALLY.unit}</ACTUALQTY>
          <BILLEDQTY> ${i.qty} ${TALLY.unit}</BILLEDQTY>
          <BATCHALLOCATIONS.LIST>
            <GODOWNNAME>${esc(TALLY.godown)}</GODOWNNAME><BATCHNAME>Primary Batch</BATCHNAME>
            <AMOUNT>${otherSign}${amt(i.amount)}</AMOUNT>
            <ACTUALQTY> ${i.qty} ${TALLY.unit}</ACTUALQTY><BILLEDQTY> ${i.qty} ${TALLY.unit}</BILLEDQTY>
          </BATCHALLOCATIONS.LIST>
          <ACCOUNTINGALLOCATIONS.LIST>
            <LEDGERNAME>${esc(mainLedger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${otherDeemed}</ISDEEMEDPOSITIVE>
            <AMOUNT>${otherSign}${amt(i.amount)}</AMOUNT>
          </ACCOUNTINGALLOCATIONS.LIST>
        </ALLINVENTORYENTRIES.LIST>`).join('');

  const ledger = (name: string, deemed: string, sign: string, v: number) => `
        <LEDGERENTRIES.LIST>
          <LEDGERNAME>${esc(name)}</LEDGERNAME>
          <ISDEEMEDPOSITIVE>${deemed}</ISDEEMEDPOSITIVE>
          <AMOUNT>${sign}${amt(v)}</AMOUNT>
        </LEDGERENTRIES.LIST>`;

  const roundOff = r2(b.grandTotal - (b.totalAmount + b.tcs));
  let extra = '';
  if (b.tcs) extra += ledger(TALLY.tcsLedger, otherDeemed, otherSign, b.tcs);
  if (roundOff) {
    // round-off is on the "other" side when positive
    const neg = roundOff < 0;
    extra += ledger(TALLY.roundOffLedger, neg ? partyDeemed : otherDeemed, neg ? partySign : otherSign, Math.abs(roundOff));
  }

  return `
      <VOUCHER VCHTYPE="${vtype}" ACTION="Create" OBJVIEW="Invoice Voucher View">
        <DATE>${date}</DATE>
        <VOUCHERTYPENAME>${vtype}</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${b.billNo}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${esc(party)}</PARTYLEDGERNAME>
        <PARTYMAILINGNAME>${esc(b.customer.name)}</PARTYMAILINGNAME>
        <BASICBUYERADDRESS.LIST TYPE="String"><BASICBUYERADDRESS>${esc(b.customer.address)}</BASICBUYERADDRESS><BASICBUYERADDRESS>${esc(b.customer.place)}</BASICBUYERADDRESS></BASICBUYERADDRESS.LIST>
        ${b.customer.gstin ? `<PARTYGSTIN>${esc(b.customer.gstin)}</PARTYGSTIN>` : ''}
        <PERSISTEDVIEW>Invoice Voucher View</PERSISTEDVIEW>
        <ISINVOICE>Yes</ISINVOICE>
        <NARRATION>${esc(narration(b))}</NARRATION>${ledger(party, partyDeemed, partySign, b.grandTotal)}${extra}${inv}
      </VOUCHER>`;
}

export function buildTallyXml(bills: TallyBill[], mode: TallyMode, company?: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>Vouchers</ID></HEADER>
  <BODY>
    <DESC><STATICVARIABLES>${company ? `<SVCURRENTCOMPANY>${esc(company)}</SVCURRENTCOMPANY>` : ''}</STATICVARIABLES></DESC>
    <DATA>
      <TALLYMESSAGE xmlns:UDF="TallyUDF">${bills.map(b => voucher(b, mode)).join('')}
      </TALLYMESSAGE>
    </DATA>
  </BODY>
</ENVELOPE>
`;
}
