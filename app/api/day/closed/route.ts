import { NextResponse } from 'next/server';
import { listClosedDays } from '../../../day-actions';
import { db } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [days, b] = await Promise.all([listClosedDays(), db.setting.findUnique({ where: { key: 'lastBackupAt' } })]);
  const ist = (d: Date) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
  return NextResponse.json({ days, backupToday: !!b?.value && ist(new Date(b.value)) === ist(new Date()) }, { headers: { 'Cache-Control': 'no-store' } });
}
