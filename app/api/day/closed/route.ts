import { NextResponse } from 'next/server';
import { listClosedDays } from '../../../day-actions';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ days: await listClosedDays() }, { headers: { 'Cache-Control': 'no-store' } });
}
