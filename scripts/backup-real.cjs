// Full backup of the database the app is connected to (all tables -> one JSON file OUTSIDE the project folder, readable only by you).
// Usage:  DATABASE_URL="<the real pooled URL>" node scripts/backup-real.cjs before-migration
// It prints only the file name and the row count of each table (never the connection string). Check the counts before you continue.
const { PrismaClient, Prisma } = require('@prisma/client');
const fs = require('fs'), os = require('os'), path = require('path');
const label = (process.argv[2] || 'backup').replace(/[^a-z0-9-_]/gi, '');
const db = new PrismaClient();
(async () => {
  const out = {};
  for (const m of Prisma.dmmf.datamodel.models) {
    const k = m.name[0].toLowerCase() + m.name.slice(1);
    try { out[m.name] = await db[k].findMany(); } catch (e) { out[m.name] = null; console.log('NOT BACKED UP (table missing or not readable):', m.name); }
  }
  const dir = path.join(os.homedir(), 'backups'); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${label}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify(out)); fs.chmodSync(file, 0o600);
  console.log('Backup written:', file);
  console.log(Object.entries(out).map(([k, v]) => `${k}:${v ? v.length : 'missing'}`).join('  '));
  await db.$disconnect();
})();
