import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { db } from '../../../lib/db';

export const dynamic = 'force-dynamic';

/** File > Backup: every table in one JSON file, built in memory and downloaded (nothing is written on the server). */
export async function GET() {
  const out: Record<string, unknown[]> = {};
  for (const m of Prisma.dmmf.datamodel.models) {
    const key = m.name[0].toLowerCase() + m.name.slice(1);
    out[m.name] = await (db as any)[key].findMany();
  }
  const now = new Date().toISOString();
  await db.setting.upsert({ where: { key: 'lastBackupAt' }, update: { value: now }, create: { key: 'lastBackupAt', value: now } }); // for the Go-live check / File menu reminder
  const body = JSON.stringify({ app: 'thomson-billing', createdAt: new Date().toISOString(), tables: out });
  return new NextResponse(body, { headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Disposition': `attachment; filename="thomson-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    'Cache-Control': 'no-store',
  } });
}
