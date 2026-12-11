# Thomson Agencies Billing App – Data Model & Tally Integration Summary

Stack: Next.js 15 (App Router), TypeScript, Tailwind, Prisma 6 + SQLite (`prisma/dev.db`). Server actions in `app/actions.ts`.
**Tally integration currently produces XML only (TallyPrime HTTP-XML import). No JSON payload exists yet.**

## 1. Database schema (prisma/schema.prisma)

| Model | Fields |
|---|---|
| Customer | id, name, address, place, gstin, phone, **tallyLedger** |
| Branch | id, **code (unique)**, name, place, **tallyLedger**, customerId? → Customer (SetNull) |
| FeedItem | id, name, rate (Float), bagWeight, **tallyStockItem**, sortOrder |
| Bill | id, **billNo (unique Int)**, date (DateTime, UTC midnight), customerId → Customer (Restrict), remarks, totalQty, totalAmount, tcsRate, tcs, grandTotal, **tallyStatus** ("Pending"/"Synced"), createdAt, updatedAt |
| BillItem | id, billId (cascade), feedItemId? (SetNull), name, tallyStockItem, qty, rate, amount — **snapshots** of the feed item at bill time |
| BillBranch | id, billId (cascade), branchId? (SetNull), code, name, place, tallyLedger, qty — **snapshots** |

Notes:
- One bill = one customer (party), N feed lines (BillItem), N branch allocation lines (BillBranch).
- Sum of BillBranch.qty is *expected* to equal sum of BillItem.qty (UI warns/confirms if not; not enforced in DB).
- Money is Float rounded to 2 decimals (`r2`). `grandTotal = Math.round(totalAmount + tcs)`, so a round-off difference can exist.
- Bill numbers: next = max(billNo)+1, starting at 14738 when empty (seed has sample bill 14737).
- Editing a saved bill resets `tallyStatus` to "Pending".

## 2. Billing flow
- `saveBill(payload)` (server action): validates customer + ≥1 feed qty, loads FeedItem/Branch masters, snapshots names/ledgers into BillItem/BillBranch, computes totals, saves in a transaction (create or delete-children-and-recreate on update).
- Payload: `{ id?, date: "YYYY-MM-DD", customerId, remarks, tcsRate, tcs, items:[{feedItemId, qty, rate}], branches:[{branchId, qty}] }`.
- Other actions: `getBillByNo`, `navBill(first|prev|next|last)`, `getNextBillNo`, `deleteBill`, `setTallyStatus(ids, status)`, `getPrintBill`, admin `saveRecord/deleteRecord`.

## 3. Tally integration (what exists)

Files: `lib/tally.ts` (XML builder), `app/api/tally/route.ts` (API), `lib/company.ts` (`TALLY` config), `.env`, UI at `/bills` (`app/bills/BillsTable.tsx`).

### API routes (`/api/tally`)
- `GET /api/tally?ids=1,2,3&mode=sale|purchase|transfer` → downloads XML file (ids = Bill.id, not billNo).
- `POST /api/tally` body `{ ids:number[], mode }` → builds same XML and POSTs it server-side (`Content-Type: text/xml`, 15 s timeout) to `TALLY_URL` (default `http://localhost:9000`). Parses `<CREATED>` and `<ERRORS>` / `<LINEERROR>` from the response; if created>0 and errors==0 it sets those bills `tallyStatus="Synced"`; otherwise returns `{ok:false,error}`. No retry, no per-voucher result mapping, no duplicate check.
- Manual "Mark Synced/Pending" uses the `setTallyStatus` server action.

### Env / config
- `.env`: `TALLY_URL="http://localhost:9000"`, `TALLY_COMPANY=""` (→ `<SVCURRENTCOMPANY>` if set).
- `lib/company.ts` `TALLY` (all are **assumptions to be matched to the real Tally company**): salesLedger "Sales", purchaseLedger "Purchases", tcsLedger "TCS Receivable", roundOffLedger "Round Off", saleVoucherType "Credit Sales", purchaseVoucherType "Purchase", transferVoucherType "Stock Journal", unit "Bags", godown "Main Location".

### Envelope
`ENVELOPE > HEADER(TALLYREQUEST=Import, TYPE=Data, ID=Vouchers) > BODY > DESC(STATICVARIABLES) + DATA > TALLYMESSAGE > VOUCHER*`

### Field mapping (Sale/Purchase voucher, `ACTION="Create"`, `OBJVIEW="Invoice Voucher View"`)
| Tally | Source |
|---|---|
| VCHTYPE / VOUCHERTYPENAME | TALLY.saleVoucherType / purchaseVoucherType |
| DATE | Bill.date as YYYYMMDD |
| VOUCHERNUMBER | Bill.billNo |
| PARTYLEDGERNAME | Customer.tallyLedger (fallback Customer.name) |
| PARTYMAILINGNAME, BASICBUYERADDRESS.LIST, PARTYGSTIN | Customer name, address, place, gstin |
| ISINVOICE / PERSISTEDVIEW | Yes / Invoice Voucher View |
| NARRATION | remarks + " \| Branches: {branch.tallyLedger or name}-{qty}, ..." |
| Party LEDGERENTRIES.LIST | amount = Bill.grandTotal; sale: ISDEEMEDPOSITIVE=Yes, AMOUNT negative |
| ALLINVENTORYENTRIES.LIST (per BillItem qty>0) | STOCKITEMNAME = tallyStockItem (fallback name); RATE "x/Bags"; AMOUNT; ACTUALQTY/BILLEDQTY " N Bags"; BATCHALLOCATIONS (godown, "Primary Batch"); ACCOUNTINGALLOCATIONS → Sales/Purchases ledger |
| TCS ledger entry | only if tcs>0: TALLY.tcsLedger, amount = Bill.tcs |
| Round-off ledger entry | only if grandTotal − (totalAmount+tcs) ≠ 0 |
Purchase mode flips signs/deemed-positive. Transfer mode = Stock Journal: INVENTORYENTRIESOUT (godown "Main Location") + INVENTORYENTRIESIN (godown named after customer ledger); no party/ledger entries.

### Branch handling (important design decision)
Branches are **not** posted as separate ledgers/vouchers/cost centres. Only the customer is the party; branch qty + branch tallyLedger appear in NARRATION. Branch.tallyLedger exists in the DB for a future mapping.

## 4. Known gaps / things to decide when mapping JSON
- No JSON export/import; only XML. (Whether your TallyPrime version accepts JSON must be checked against its docs.)
- No GST/tax ledgers (no CGST/SGST/IGST), no HSN, no bill-wise (`BILLALLOCATIONS`) reference, no ledger/stock-item master creation (they must already exist in Tally with exact names).
- No idempotency: re-pushing an already-Synced bill would create a duplicate; the UI does not block it.
- Success detection is regex-based on Tally's response.
- Sample seed data (rates, GSTIN `32AAAAA0000A1Z5`, branch codes) is placeholder. Company GSTIN/phone in `lib/company.ts` are empty.
- Currently verified: XML generation output reviewed for a sample bill (14737). **Not tested against a real Tally instance.**

## 5. Sample canonical bill object (what a JSON mapper would read)
```json
{
  "billNo": 14737, "date": "2026-12-04", "remarks": "Sample bill",
  "customer": { "name": "ANNA POULTRY FARM", "tallyLedger": "ANNA POULTRY FARM", "address": "P.O. THAZHEKKAD", "place": "KOMBODINJAMMAKKAL", "gstin": "32AAAAA0000A1Z5" },
  "items": [ { "name": "Pre Starter 50 kg", "tallyStockItem": "PRE STARTER 50 KG", "qty": 40, "rate": 2150, "amount": 86000 }, { "name": "Starter 50 kg", "tallyStockItem": "STARTER 50 KG", "qty": 60, "rate": 2080, "amount": 124800 } ],
  "branches": [ { "code": "217", "name": "NARAYANAN", "tallyLedger": "NARAYANAN (217)", "qty": 40 }, { "code": "223", "name": "AMEER ALI", "tallyLedger": "AMEER ALI (223)", "qty": 30 }, { "code": "241", "name": "ABUBAKKAR", "tallyLedger": "ABUBAKKAR (241)", "qty": 30 } ],
  "totalQty": 100, "totalAmount": 210800, "tcsRate": 0, "tcs": 0, "grandTotal": 210800, "tallyStatus": "Pending"
}
```
