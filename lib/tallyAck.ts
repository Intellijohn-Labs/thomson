// Reads the body Tally sends to POST /api/tally/ack after it imported records. Pure (no database), so tests can run it.
//
// Tally team format (one entry per record):
//   { "Response": [ { "ids": 1, "type": "sales", "tallyMasterIds": "ID:13424" }, ... ] }
// Earlier format (still accepted, so nothing already built against it breaks):
//   { "type": "sales", "ids": [1, 2], "tallyMasterIds": { "1": "ID:13424" } }   (also billNos / voucherNums / voucherNos for purchase)
// "type" is "sales", "receipts" (or "receipt") or "purchase" (or "purchases").
export type AckType = 'sales' | 'receipts' | 'purchase';
export type AckGroup = { type: AckType; ids: number[]; nums: (string | number)[]; masters: Record<string, string> };
export type AckParsed = { ok: true; format: 'Response' | 'legacy'; groups: AckGroup[] } | { ok: false; error: string };

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const typeOf = (v: unknown): AckType | null => { const s = String(v ?? '').trim().toLowerCase(); return s === 'sales' ? 'sales' : s === 'receipts' || s === 'receipt' ? 'receipts' : s === 'purchase' || s === 'purchases' ? 'purchase' : null; };
const idOf = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && Number.isInteger(n) ? n : null; };
const text = (v: unknown): string | undefined => (v == null || v === '' || typeof v === 'object' ? undefined : String(v).trim() || undefined);

export function parseAck(b: any): AckParsed {
  if (b == null || typeof b !== 'object' || Array.isArray(b)) return { ok: false, error: 'Body must be a JSON object.' };

  if ('Response' in b) {
    if (!Array.isArray(b.Response) || !b.Response.length) return { ok: false, error: '"Response" must be a non-empty array.' };
    const groups: AckGroup[] = [];
    for (let i = 0; i < b.Response.length; i++) {
      const r = b.Response[i];
      const at = `Response[${i}]`;
      if (r == null || typeof r !== 'object') return { ok: false, error: `${at} must be an object with ids, type and tallyMasterIds.` };
      const type = typeOf(r.type);
      if (!type) return { ok: false, error: `${at}.type must be "sales", "receipts" or "purchase".` };
      const ids = list(r.ids).map(idOf);
      if (!ids.length || ids.some(n => n === null)) return { ok: false, error: `${at}.ids must be a whole number (or a list of them).` };
      const good = ids as number[];
      const masters: Record<string, string> = {};
      const m = r.tallyMasterIds;
      if (m && typeof m === 'object' && !Array.isArray(m)) { for (const [k, v] of Object.entries(m)) { const s = text(v); if (s) masters[k] = s; } }
      else if (Array.isArray(m)) { good.forEach((id, k) => { const s = text(m[k]); if (s) masters[String(id)] = s; }); }
      else { const s = text(m); if (s) { if (good.length !== 1) return { ok: false, error: `${at}: one tallyMasterIds text cannot be shared by ${good.length} ids; send one entry per id.` }; masters[String(good[0])] = s; } }
      groups.push({ type, ids: good, nums: [], masters });
    }
    return { ok: true, format: 'Response', groups };
  }

  const type = typeOf(b.type);
  if (!type) return { ok: false, error: 'type must be "sales", "receipts" or "purchase".' };
  const ids = list(b.ids).map(Number).filter(n => Number.isInteger(n));
  const nums = list(type === 'sales' ? b.billNos : type === 'purchase' ? (b.voucherNos ?? b.srNos) : b.voucherNums) as (string | number)[];
  if (!ids.length && !nums.length) return { ok: false, error: type === 'sales' ? 'Send ids or billNos.' : type === 'purchase' ? 'Send ids or voucherNos.' : 'Send ids or voucherNums.' };
  const masters: Record<string, string> = {};
  if (b.tallyMasterIds && typeof b.tallyMasterIds === 'object') for (const [k, v] of Object.entries(b.tallyMasterIds)) { const s = text(v); if (s) masters[k] = s; }
  return { ok: true, format: 'legacy', groups: [{ type, ids, nums, masters }] };
}
