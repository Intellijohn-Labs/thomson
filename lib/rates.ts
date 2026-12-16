// Effective-dated item rates: a bill uses the latest rate on or before its date; FeedItem.rate is the fallback.
export type RateRow = { feedItemId: number; date: string; rate: number }; // date = yyyy-mm-dd

export function rateOn(f: { id: number; rate: number }, table: RateRow[], date: string): number {
  let best: RateRow | undefined;
  for (const r of table) if (r.feedItemId === f.id && r.date <= date && (!best || r.date > best.date)) best = r;
  return best ? best.rate : f.rate;
}
