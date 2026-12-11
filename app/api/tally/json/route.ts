import { db } from '../../../../lib/db';
import { serializeBillsToTallyJson, serializeReceiptsToTallyJson } from '../../../../lib/tally-json';
import { loadTallySettings } from '../../../../lib/tallySettings';
import { TallyExportError, assertSettings } from '../../../../lib/tallySettingsDefs';
import { isPushBlocked } from '../../../../lib/tallyStatus';
import { NextRequest, NextResponse } from 'next/server';

const parseIds = (s: string | null) => (s ?? '').split(',').map(Number).filter(Boolean);

async function load(type: 'sales' | 'receipt', ids: number[]) {
  const settings = await loadTallySettings();
  if (type === 'receipt') {
    const rows = await db.receipt.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' }, include: { customer: true, allocations: { orderBy: { id: 'asc' } } } });
    return { rows, settings, build: (rs: typeof rows) => serializeReceiptsToTallyJson(rs, settings) };
  }
  const rows = await db.bill.findMany({
    where: { id: { in: ids } }, orderBy: { billNo: 'asc' },
    include: { customer: true, items: { orderBy: { id: 'asc' }, include: { feedItem: true } } },
  });
  return { rows, settings, build: (rs: typeof rows) => serializeBillsToTallyJson(rs, settings) };
}

const fail = (e: unknown, extra: object = {}) =>
  e instanceof TallyExportError
    ? NextResponse.json({ ok: false, error: e.message, details: e.details, ...extra }, { status: 422 })
    : NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Export failed', ...extra }, { status: 500 });

/** Download: /api/tally/json?type=sales|receipt&ids=1,2  (422 + JSON error if the export is blocked) */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const type = sp.get('type') === 'receipt' ? 'receipt' : 'sales';
  try {
    const { rows, build } = await load(type, parseIds(sp.get('ids')));
    if (!rows.length) return NextResponse.json({ ok: false, error: 'No records selected' }, { status: 400 });
    const body = JSON.stringify((build as any)(rows), null, 2);
    return new NextResponse(body, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${type === 'receipt' ? 'receipt' : 'Sales'}.json"`,
      },
    });
  } catch (e) { return fail(e); }
}

/** Push: body { type, ids, force? } -> POST JSON to the endpoint set in Tally Settings; marks Synced on HTTP success. */
export async function POST(req: NextRequest) {
  const { type: t, ids, force } = await req.json();
  const type = t === 'receipt' ? 'receipt' : 'sales';
  try {
    const { rows, settings, build } = await load(type, ids ?? []);
    if (!rows.length) return NextResponse.json({ ok: false, error: 'No records selected' }, { status: 400 });
    assertSettings(type, settings, true);

    const label = (r: any) => (type === 'receipt' ? r.voucherNum : String(r.billNo));
    const blocked = force ? [] : rows.filter((r: any) => isPushBlocked(r.tallyStatus));
    const skipped = blocked.map((r: any) => `${label(r)} (${r.tallyStatus})`);
    const todo = rows.filter((r: any) => force || !isPushBlocked(r.tallyStatus));
    if (!todo.length) {
      return NextResponse.json({ ok: false, error: 'All selected records were already sent, edited after sync, or need checking. Use force to send anyway (may create duplicates in Tally).', skipped });
    }
    const payload = JSON.stringify((build as any)(todo)); // throws (and nothing is sent) if any record is blocked
    const endpoint = type === 'receipt' ? settings.receiptEndpoint : settings.salesEndpoint;
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, signal: AbortSignal.timeout(20000) });
      const text = await res.text();
      if (!res.ok) return NextResponse.json({ ok: false, error: `Endpoint responded ${res.status}: ${text.slice(0, 300)}`, skipped });
      const where = { id: { in: todo.map((r: any) => r.id) } };
      if (type === 'receipt') await db.receipt.updateMany({ where, data: { tallyStatus: 'Synced' } });
      else await db.bill.updateMany({ where, data: { tallyStatus: 'Synced' } });
      return NextResponse.json({ ok: true, sent: todo.length, skipped, response: text.slice(0, 300) });
    } catch (e: any) {
      return NextResponse.json({ ok: false, error: 'Could not reach the endpoint: ' + (e?.message ?? 'error'), skipped });
    }
  } catch (e) { return fail(e); }
}
