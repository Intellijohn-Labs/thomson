import { db } from '../../../lib/db';
import { buildTallyXml, type TallyMode, type TallyBill } from '../../../lib/tally';
import { NextRequest, NextResponse } from 'next/server';

async function load(ids: number[]): Promise<TallyBill[]> {
  const bills = await db.bill.findMany({
    where: { id: { in: ids } }, orderBy: { billNo: 'asc' },
    include: { customer: true, items: true, branches: true },
  });
  return bills as unknown as TallyBill[];
}
const parseIds = (s: string | null) => (s ?? '').split(',').map(Number).filter(Boolean);
const parseMode = (s: string | null): TallyMode => (s === 'purchase' || s === 'transfer' ? s : 'sale');

/** Download XML: /api/tally?ids=1,2,3&mode=sale|purchase|transfer */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const bills = await load(parseIds(sp.get('ids')));
  if (!bills.length) return new NextResponse('No bills selected', { status: 400 });
  const xml = buildTallyXml(bills, parseMode(sp.get('mode')), process.env.TALLY_COMPANY || undefined);
  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="tally-${parseMode(sp.get('mode'))}-${bills.length}-bills.xml"`,
    },
  });
}

/** Push to Tally (HTTP-XML on localhost:9000) and mark the bills Synced on success. */
export async function POST(req: NextRequest) {
  const { ids, mode, force } = await req.json();
  const selected = await load(ids ?? []);
  if (!selected.length) return NextResponse.json({ ok: false, error: 'No bills selected' }, { status: 400 });
  // Skip bills already marked Synced (unless force) so a re-push cannot create duplicate vouchers in Tally.
  const synced = await db.bill.findMany({ where: { id: { in: selected.map(b => b.id!) }, tallyStatus: 'Synced' }, select: { id: true, billNo: true } });
  const syncedIds = new Set(force ? [] : synced.map(b => b.id));
  const skipped = force ? [] : synced.map(b => String(b.billNo));
  const bills = selected.filter(b => !syncedIds.has(b.id!));
  if (!bills.length) {
    return NextResponse.json({ ok: false, error: 'All selected bills are already Synced. Tick "force" to send them again.', skipped });
  }
  const xml = buildTallyXml(bills, parseMode(mode), process.env.TALLY_COMPANY || undefined);
  try {
    const res = await fetch(process.env.TALLY_URL || 'http://localhost:9000', {
      method: 'POST', headers: { 'Content-Type': 'text/xml' }, body: xml, signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    const created = Number(/<CREATED>(\d+)<\/CREATED>/.exec(text)?.[1] ?? 0);
    const errors = Number(/<ERRORS>(\d+)<\/ERRORS>/.exec(text)?.[1] ?? 0);
    const lineErr = /<LINEERROR>([^<]*)<\/LINEERROR>/.exec(text)?.[1];
    if (res.ok && created > 0 && errors === 0) {
      await db.bill.updateMany({ where: { id: { in: bills.map(b => b.id!) } }, data: { tallyStatus: 'Synced' } });
      return NextResponse.json({ ok: true, created, skipped });
    }
    return NextResponse.json({ ok: false, error: lineErr || `Tally responded: created=${created}, errors=${errors}`, raw: text.slice(0, 500), skipped });
  } catch {
    return NextResponse.json({ ok: false, error: 'Cannot reach Tally at ' + (process.env.TALLY_URL || 'localhost:9000') + '. Is TallyPrime open with the company loaded and ODBC/HTTP port 9000 enabled?' });
  }
}
