import { unstable_cache } from 'next/cache';
import { db } from './db';

export const STARTS_TAG = 'starts';
export const START_KEYS = { credit: 'start.creditBill', cash: 'start.cashBill', purchase: 'start.purchase', receipt: 'start.receipt' } as const;
export type Starts = Record<keyof typeof START_KEYS, number>;

/** "Starting numbers": where numbering continues from the old software. 0 = not set. Cached; cleared when saved. */
export const getStarts = unstable_cache(async (): Promise<Starts> => {
  const rows = await db.setting.findMany({ where: { key: { startsWith: 'start.' } } });
  const v = (k: string) => Math.floor(Number(rows.find(r => r.key === k)?.value) || 0);
  return { credit: v(START_KEYS.credit), cash: v(START_KEYS.cash), purchase: v(START_KEYS.purchase), receipt: v(START_KEYS.receipt) };
}, ['starts'], { tags: [STARTS_TAG], revalidate: 3600 });

/** The next number: one more than the highest used, but never below the starting number. */
export const nextNumber = (highestUsed: number | null | undefined, first: number, start: number) =>
  Math.max(highestUsed ? highestUsed + 1 : first, start);

export const receiptNo = (voucherNum: string) => Number(/(\d+)\s*$/.exec(voucherNum)?.[1] ?? 0);
