import { safeEqual } from './auth';

export type KeyCheck = { ok: true } | { ok: false; status: 401 | 503; error: string };

/** Pure check (no Next imports) so it can be unit-tested. Accepts Authorization: Bearer, x-api-key header, or ?api_key=. */
export function checkApiKey(get: (header: string) => string | null, query: string | null, configured: string | undefined): KeyCheck {
  if (!configured) return { ok: false, status: 503, error: 'TALLY_API_KEY is not configured on the server.' };
  const bearer = /^Bearer\s+(.+)$/i.exec(get('authorization') ?? '')?.[1]?.trim();
  const given = bearer || get('x-api-key')?.trim() || query || '';
  if (!given || !safeEqual(given, configured)) return { ok: false, status: 401, error: 'Unauthorized: missing or invalid API key.' };
  return { ok: true };
}
