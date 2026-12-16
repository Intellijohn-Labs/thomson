# Go-live guide (simple steps)

Do these in order. Take your time. Nothing here needs a developer except step 1.

## 1. Moving the real data to the new version (one time, by the owner with a developer)
1. Open File > Backup in the app (or run `node scripts/backup-real.cjs before-migration` with the real DATABASE_URL set). Keep the file safe. Check the row counts it prints.
2. In the Supabase SQL editor run `scripts/real-verify.sql` and save the output (the "before" numbers).
3. Run `scripts/real-migration.sql` once. It only ADDS tables and columns. It is safe to run again. If anything fails, nothing changes.
4. Run `scripts/real-verify.sql` again. Every old table must show the same numbers as before. Every table must show `rowsecurity = true`.
5. If something is wrong: `scripts/real-rollback.sql` removes only the new things, then restore from the backup if needed (see RUNBOOK.md).

## 2. First login
1. Open the site. There is no ready-made login. On the login page use the **Create Account** tab: enter your Email ID (for example `name@thomsonagencies.in`) and choose a password (at least 8 characters), and type the Admin Registration Code `THOMSON-ADMIN`. This code is always accepted.
2. Staff can create their own account the same way, or you add them under **File > Manage Users**. **Security note:** `THOMSON-ADMIN` is written in the public code, so anyone who finds the site address and knows it can create an account. Keep the site address private, or ask the developer to remove the built-in code once your accounts exist.
3. Use the **Logout** button (top right) when you leave the counter.

## 3. Put in your shop details
1. **File > Go-live Check** shows a list with green, amber and red dots. Work through it.
2. **Tally Settings** (Tools menu): enter the Tally name, godown and branch when Tally is ready. Empty is fine until then. Also fill the printed heading (address, place, PIN, phone, GSTIN).
3. **Rates** (top bar): choose the date, type today's rate for each item, press Enter after each, and answer **Y** to save.
4. Check bag weights in the same window (Items and bag weights).

## 4. Fast data entry
**File > Import (CSV / Excel)** loads customers, branches (with their customer) and item rates.
1. Choose what to import. Click **Download sample file** and fill it in Excel (save as CSV or .xlsx).
2. Choose your file. The screen shows a **dry run**: every row is marked new, existing, unchanged or error. Nothing is saved yet.
3. Fix errors in your file and choose it again. When the list looks right press **Import** and answer **Y**.
4. Existing rows are never changed unless you tick "update existing" and say Yes.
Import customers first, then branches.

## 5. Starting numbers
On **File > Go-live Check**, right side: type the next Credit Sales bill number, Cash Sales number, Purchase number and Receipt number from your old software. The app will not accept a number lower than one already used.

## 6. Before the first real bill
- Backup done today (Go-live Check shows green).
- Print one test bill (A5 and dot matrix) and compare it with your old bill.
- Make one test bill, then delete it (Delete button) so the numbers stay clean. Or set the Starting numbers after the test.

## 7. Every day
1. Open the site, log in. 2. Set today's rates. 3. Bill. 4. At closing: **File > Day Sales Closing**. 5. **File > Backup** (the File menu shows an orange mark until you have backed up today).
