# Runbook: backup, restore, rollback, problems

## Backup
- Every day: **File > Backup** downloads one JSON file with all data. Keep copies on two places (laptop + pen drive or cloud). The File menu shows an orange mark when today's backup is missing.
- Full backup of the real database before any change: `DATABASE_URL="<real pooled url>" node scripts/backup-real.cjs <label>`. The file goes to `~/backups` (only you can read it). It prints only row counts.
- Supabase also keeps its own daily backups (Dashboard > Database > Backups). Check that it is on for your plan.

## Restore
1. Stop people from billing (tell them to wait).
2. Take a fresh backup first (so you can go back again).
3. Ask a developer to load the JSON backup into the database (the backup is a list of rows per table). Never restore over today's data without a fresh backup.
4. Compare bill counts and the grand total with `scripts/real-verify.sql` and with your last printed Day Sales report.

## Roll back a bad deploy (website)
1. Vercel dashboard > the project > **Deployments**.
2. Find the last good deployment (green, from before the problem) > the three dots > **Promote to Production** (or **Instant Rollback**).
3. The data is NOT touched by this. Only the website code goes back.
4. If the problem was caused by a database change: run `scripts/real-rollback.sql` only if told to by the developer, and keep the backup.

## If the site shows an error
| What you see | What to do |
|---|---|
| Login page keeps saying wrong password | Wait 15 minutes after many wrong tries, then try again. Forgot it? Another signed-in user can remove the account and add it again (File > Manage Users). If nobody can sign in, a developer deletes the `auth.users` row (and `auth.user`/`auth.passHash` if present) in the `Setting` table; Create Account with the code `THOMSON-ADMIN` always works, so you can make a new account at any time. |
| "Application error" / white page | Refresh once. If it stays: Vercel > project > **Logs**, look for the red line, send it to the developer. Roll back the deploy if it began after an update. |
| Bills do not save, "could not be saved" | Read the message in the status bar. Closed day: File > Day Sales Opening. Wrong number: Go-live Check. Database down: see below. |
| Everything is very slow or "database" errors | Supabase dashboard: is the project paused or over its limits? Check Settings > Database connection pooler is ON and the URL ends with `pgbouncer=true&connection_limit=1`. |
| Tally connector gets 401/503 | 503 = `TALLY_API_KEY` is not set on Vercel. 401 = the connector uses the wrong key. The login does not apply to these two routes. |
| Numbers look wrong after a change | Do not enter more bills. Take a backup, then call the developer. |

## Logs and timing
The server log has one line per page or action: `PERF page /billing db_calls=5 db_ms=300`. Look at Vercel > Logs and search for `PERF`. High `db_ms` = slow database; high `db_calls` = too many queries.
