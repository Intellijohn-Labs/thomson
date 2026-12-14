import { NextRequest, NextResponse } from 'next/server';
import { checkApiKey } from './apiKey';

/** Returns an error response if the request has no valid TALLY_API_KEY, otherwise null. */
export function requireApiKey(req: NextRequest): NextResponse | null {
  const r = checkApiKey(h => req.headers.get(h), req.nextUrl.searchParams.get('api_key'), process.env.TALLY_API_KEY);
  return r.ok ? null : NextResponse.json({ status: 'error', error: r.error }, { status: r.status, headers: r.status === 401 ? { 'WWW-Authenticate': 'Bearer' } : {} });
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** ?from=YYYY-MM-DD&to=YYYY-MM-DD -> a Prisma date filter (dates are stored at UTC midnight), or an error text. */
export function dateRange(sp: URLSearchParams): { where: { gte?: Date; lte?: Date } } | { error: string } {
  const where: { gte?: Date; lte?: Date } = {};
  for (const [k, key] of [['from', 'gte'], ['to', 'lte']] as const) {
    const v = sp.get(k);
    if (!v) continue;
    const d = new Date(v + 'T00:00:00.000Z');
    if (!DAY.test(v) || Number.isNaN(d.getTime())) return { error: `"${k}" must be a date like 2026-12-31.` };
    where[key] = d;
  }
  return { where };
}
