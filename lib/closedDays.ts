import { db } from './db';

/**
 * A closed day cannot have its bills edited or deleted. Returns an error text if the (old and/or new) bill date is a closed day,
 * otherwise null. Tally status actions ("mark as sent") are NOT blocked by this.
 */
export async function assertDayOpen(...dates: (Date | null | undefined)[]): Promise<string | null> {
  const ds = dates.filter((d): d is Date => !!d);
  if (!ds.length) return null;
  const hit = await db.closedDay.findFirst({ where: { date: { in: ds } } });
  return hit ? `The day ${hit.date.toISOString().slice(0, 10).split('-').reverse().join('/')} is closed. Open it (File > Day Sales Opening) to change or delete its bills.` : null;
}
