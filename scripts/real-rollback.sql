-- ROLLBACK of real-migration.sql. WARNING: this DELETES everything stored in the new tables/columns (cash bills, purchases, suppliers,
-- closed days, dated rates, damaged-feed values, customer kind etc.). Use it only right after a failed go-live, and restore from the backup
-- (scripts/backup-real.cjs file) if you need the new data back. Old tables keep all their original rows and columns.
-- PARTIAL ROLLBACK (only the Purchase -> Tally columns; keeps purchases and everything else). Run these three lines on their own to undo just that section:
--   BEGIN; SET LOCAL search_path TO public; DROP INDEX IF EXISTS "Purchase_tallyStatus_idx";
--   ALTER TABLE "Purchase" DROP COLUMN IF EXISTS "supplierInvoiceDate", DROP COLUMN IF EXISTS "tallyStatus", DROP COLUMN IF EXISTS "tallyMasterId", DROP COLUMN IF EXISTS "syncedAt"; COMMIT;
BEGIN;
SET LOCAL search_path TO public;
DROP TABLE IF EXISTS "RateLog", "ItemRate", "PurchaseItem", "Purchase", "Supplier", "ClosedDay", "CashBillBranch", "CashBillItem", "CashBill" CASCADE;
ALTER TABLE "Bill" DROP COLUMN IF EXISTS "damagedQty", DROP COLUMN IF EXISTS "damagedRate";
ALTER TABLE "Customer" DROP COLUMN IF EXISTS "kind", DROP COLUMN IF EXISTS "district", DROP COLUMN IF EXISTS "tin", DROP COLUMN IF EXISTS "cstNo", DROP COLUMN IF EXISTS "openingDr", DROP COLUMN IF EXISTS "advanceCr";
ALTER TABLE "FeedItem" DROP COLUMN IF EXISTS "active";
DROP INDEX IF EXISTS "Bill_date_idx", "Bill_customerId_idx", "Bill_tallyStatus_idx", "BillItem_billId_idx", "BillBranch_billId_idx", "Receipt_date_idx", "Receipt_customerId_idx", "ReceiptAllocation_receiptId_idx";
COMMIT;
