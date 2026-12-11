export const COMPANY = {
  name: 'THOMSON AGENCIES - KOMBODINJAMMAKKAL',
  short: 'THOMSON AGENCIES',
  address: 'KOMBODINJAMMAKKAL, THRISSUR DIST, KERALA',
  gstin: '', // fill in your GSTIN
  phone: '',
  voucherType: 'CREDIT SALES',
};
// Names of the ledgers in Tally that vouchers are posted to. Change to match your Tally company.
export const TALLY = {
  salesLedger: 'Sales',
  purchaseLedger: 'Purchases',
  tcsLedger: 'TCS Receivable',
  roundOffLedger: 'Round Off',
  saleVoucherType: 'Credit Sales',
  purchaseVoucherType: 'Purchase',
  transferVoucherType: 'Stock Journal',
  unit: 'Bags',
  godown: 'Main Location',
};

// Tally JSON integration (Sales.json / receipt.json formats). Confirm these values with the Tally team.
export const TALLY_JSON = {
  godown: 'Main Location',   // Sales.json "godown"
  branch: 'Main',            // Sales.json "branch"
  // How TCS is sent in Sales.json:
  //  'otherCharges'  -> bill.tcs goes in top-level "otherCharges"
  //  'serviceLedger' -> bill.tcs goes in as an extra item line (like FREIGHT CHARGES) with serviceLedger = tcsLedger
  tcsMode: 'otherCharges' as 'otherCharges' | 'serviceLedger',
  tcsLedger: 'TCS RECEIVABLE',
  tcsProductName: 'TCS',
  tcsProductCode: '',
  defaultBankLedger: 'Bank',
  defaultCashLedger: 'Cash',
  integrationId: Number(process.env.TALLY_INTEGRATION_ID || 0), // receipt.json "tally_integration_id"
  companyName: process.env.TALLY_COMPANY || '',                  // receipt.json "tally_name"
};
