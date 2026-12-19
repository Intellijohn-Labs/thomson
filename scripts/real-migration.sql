-- REAL MIGRATION PACKAGE  (NOT RUN YET: run only when the owner says so, after scripts/backup-real.cjs)
-- Brings the real "public" schema from the first Tally-API version (commit a6e05d5) to the current app.
-- ADDITIVE ONLY: no existing table, column or row is changed or removed. Idempotent (IF NOT EXISTS), one transaction.
-- Order: 1) back up  2) run scripts/real-verify.sql and keep the output  3) run this file  4) run real-verify.sql again and compare.
-- If any statement fails the whole transaction is rolled back and nothing changes.
BEGIN;
SET LOCAL search_path TO public;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "advanceCr" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "cstNo" TEXT,
ADD COLUMN IF NOT EXISTS "district" TEXT,
ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'credit',
ADD COLUMN IF NOT EXISTS "openingDr" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "tin" TEXT;

-- AlterTable
ALTER TABLE "FeedItem" ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Bill" ADD COLUMN IF NOT EXISTS "damagedQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "damagedRate" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE IF NOT EXISTS "CashBill" (
    "id" SERIAL NOT NULL,
    "billNo" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "customerId" INTEGER NOT NULL,
    "remarks" TEXT NOT NULL DEFAULT '',
    "totalQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tcsRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tcs" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "grandTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "damagedQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "damagedRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CashBillItem" (
    "id" SERIAL NOT NULL,
    "billId" INTEGER NOT NULL,
    "feedItemId" INTEGER,
    "name" TEXT NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "CashBillItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CashBillBranch" (
    "id" SERIAL NOT NULL,
    "billId" INTEGER NOT NULL,
    "branchId" INTEGER,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "place" TEXT NOT NULL DEFAULT '',
    "qty" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "CashBillBranch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ClosedDay" (
    "id" SERIAL NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClosedDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Supplier" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "place" TEXT NOT NULL DEFAULT '',
    "gstin" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Purchase" (
    "id" SERIAL NOT NULL,
    "srNo" INTEGER NOT NULL,
    "invoiceNo" TEXT NOT NULL DEFAULT '',
    "date" TIMESTAMP(3) NOT NULL,
    "supplierId" INTEGER,
    "name" TEXT NOT NULL,
    "place" TEXT NOT NULL DEFAULT '',
    "gstin" TEXT NOT NULL DEFAULT '',
    "remarks" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PurchaseItem" (
    "id" SERIAL NOT NULL,
    "purchaseId" INTEGER NOT NULL,
    "product" TEXT NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "PurchaseItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ItemRate" (
    "id" SERIAL NOT NULL,
    "feedItemId" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ItemRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "RateLog" (
    "id" SERIAL NOT NULL,
    "feedItemId" INTEGER NOT NULL,
    "itemName" TEXT NOT NULL,
    "forDate" TIMESTAMP(3) NOT NULL,
    "oldRate" DOUBLE PRECISION NOT NULL,
    "newRate" DOUBLE PRECISION NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedBy" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "RateLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CashBill_billNo_key" ON "CashBill"("billNo");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CashBill_date_idx" ON "CashBill"("date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CashBill_customerId_idx" ON "CashBill"("customerId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CashBillItem_billId_idx" ON "CashBillItem"("billId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CashBillBranch_billId_idx" ON "CashBillBranch"("billId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ClosedDay_date_key" ON "ClosedDay"("date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Supplier_name_idx" ON "Supplier"("name");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Purchase_srNo_key" ON "Purchase"("srNo");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Purchase_date_idx" ON "Purchase"("date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Purchase_supplierId_idx" ON "Purchase"("supplierId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PurchaseItem_purchaseId_idx" ON "PurchaseItem"("purchaseId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ItemRate_feedItemId_date_key" ON "ItemRate"("feedItemId", "date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RateLog_changedAt_idx" ON "RateLog"("changedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Bill_date_idx" ON "Bill"("date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Bill_customerId_idx" ON "Bill"("customerId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Bill_tallyStatus_idx" ON "Bill"("tallyStatus");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "BillItem_billId_idx" ON "BillItem"("billId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "BillBranch_billId_idx" ON "BillBranch"("billId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Receipt_date_idx" ON "Receipt"("date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Receipt_customerId_idx" ON "Receipt"("customerId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ReceiptAllocation_receiptId_idx" ON "ReceiptAllocation"("receiptId");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CashBill_customerId_fkey' AND connamespace = 'public'::regnamespace) THEN
    ALTER TABLE "CashBill" ADD CONSTRAINT "CashBill_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CashBillItem_billId_fkey' AND connamespace = 'public'::regnamespace) THEN
    ALTER TABLE "CashBillItem" ADD CONSTRAINT "CashBillItem_billId_fkey" FOREIGN KEY ("billId") REFERENCES "CashBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CashBillItem_feedItemId_fkey' AND connamespace = 'public'::regnamespace) THEN
    ALTER TABLE "CashBillItem" ADD CONSTRAINT "CashBillItem_feedItemId_fkey" FOREIGN KEY ("feedItemId") REFERENCES "FeedItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CashBillBranch_billId_fkey' AND connamespace = 'public'::regnamespace) THEN
    ALTER TABLE "CashBillBranch" ADD CONSTRAINT "CashBillBranch_billId_fkey" FOREIGN KEY ("billId") REFERENCES "CashBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CashBillBranch_branchId_fkey' AND connamespace = 'public'::regnamespace) THEN
    ALTER TABLE "CashBillBranch" ADD CONSTRAINT "CashBillBranch_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Purchase_supplierId_fkey' AND connamespace = 'public'::regnamespace) THEN
    ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseItem_purchaseId_fkey' AND connamespace = 'public'::regnamespace) THEN
    ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ItemRate_feedItemId_fkey' AND connamespace = 'public'::regnamespace) THEN
    ALTER TABLE "ItemRate" ADD CONSTRAINT "ItemRate_feedItemId_fkey" FOREIGN KEY ("feedItemId") REFERENCES "FeedItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ===== Purchase -> Tally (added after the first real migration; safe to run again) =====
-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN IF NOT EXISTS "supplierInvoiceDate" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "tallyStatus" TEXT NOT NULL DEFAULT 'Pending',
ADD COLUMN IF NOT EXISTS "tallyMasterId" TEXT,
ADD COLUMN IF NOT EXISTS "syncedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Purchase_tallyStatus_idx" ON "Purchase"("tallyStatus");

-- Backfill: purchases that carry "Supplier Invoice Date: YYYY-MM-DD" in their remarks get it as their supplier invoice date (only where still empty)
UPDATE "Purchase" SET "supplierInvoiceDate" = (substring("remarks" from 'Supplier Invoice Date:[[:space:]]*([0-9]{4}-[0-9]{2}-[0-9]{2})'))::date
WHERE "supplierInvoiceDate" IS NULL AND "remarks" ~ 'Supplier Invoice Date:[[:space:]]*[0-9]{4}-[0-9]{2}-[0-9]{2}';
-- ===== end Purchase -> Tally =====

-- ===== Row level security: new tables are closed to the public API roles (same as the existing tables) =====
ALTER TABLE public."CashBill" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."CashBill" FROM anon, authenticated;
ALTER TABLE public."CashBillItem" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."CashBillItem" FROM anon, authenticated;
ALTER TABLE public."CashBillBranch" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."CashBillBranch" FROM anon, authenticated;
ALTER TABLE public."ClosedDay" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."ClosedDay" FROM anon, authenticated;
ALTER TABLE public."Supplier" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."Supplier" FROM anon, authenticated;
ALTER TABLE public."Purchase" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."Purchase" FROM anon, authenticated;
ALTER TABLE public."PurchaseItem" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."PurchaseItem" FROM anon, authenticated;
ALTER TABLE public."ItemRate" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."ItemRate" FROM anon, authenticated;
ALTER TABLE public."RateLog" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."RateLog" FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

COMMIT;
