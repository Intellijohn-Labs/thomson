-- Run BEFORE and AFTER real-migration.sql (read-only). The "before" numbers must equal the "after" numbers for every OLD table.
SELECT 'Customer' AS t, count(*) AS rows FROM public."Customer"
UNION ALL SELECT 'Branch', count(*) FROM public."Branch"
UNION ALL SELECT 'FeedItem', count(*) FROM public."FeedItem"
UNION ALL SELECT 'Bill', count(*) FROM public."Bill"
UNION ALL SELECT 'BillItem', count(*) FROM public."BillItem"
UNION ALL SELECT 'BillBranch', count(*) FROM public."BillBranch"
UNION ALL SELECT 'Receipt', count(*) FROM public."Receipt"
UNION ALL SELECT 'ReceiptAllocation', count(*) FROM public."ReceiptAllocation"
UNION ALL SELECT 'Setting', count(*) FROM public."Setting"
ORDER BY 1;

-- Bill totals (must be identical before and after)
SELECT count(*) AS bills, coalesce(sum("totalQty"),0) AS qty, coalesce(sum("totalAmount"),0) AS amount, coalesce(sum("grandTotal"),0) AS grand_total,
       coalesce(min("billNo"),0) AS first_bill, coalesce(max("billNo"),0) AS last_bill
FROM public."Bill";
SELECT coalesce(sum(amount),0) AS receipts_total, count(*) AS receipts FROM public."Receipt";
SELECT "tallyStatus", count(*) FROM public."Bill" GROUP BY 1 ORDER BY 1;

-- AFTER only: the new tables exist, are empty (except rows you added), and have row level security on
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY 1;   -- every row must show rowsecurity = true
SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'
  AND ((table_name = 'Customer' AND column_name IN ('kind','district','tin','cstNo','openingDr','advanceCr'))
    OR (table_name = 'Bill' AND column_name IN ('damagedQty','damagedRate')) OR (table_name = 'FeedItem' AND column_name = 'active')) ORDER BY 1, 2;
