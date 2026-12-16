import { PrismaClient } from '@prisma/client';
import { headers } from 'next/headers';
import { after } from 'next/server';

const g = globalThis as unknown as { prisma?: PrismaClient };
const trace = process.env.DB_TRACE === '1';

/**
 * One timing line per page / server action / API call that touches the database:
 *   PERF page /billing db_calls=5 db_ms=412
 * db_calls = Prisma calls (a nested write counts once), db_ms = first call start -> last call end.
 * Only the route (numbers replaced by ":n"), never query text, values or query strings. Cached lists are not counted.
 */
type Acc = { kind: string; route: string; n: number; first: number; last: number };
const live = new Map<string, Acc>();

async function who(): Promise<{ rid: string; kind: string; route: string } | null> {
  try {
    const h = await headers();
    const rid = h.get('x-rid');
    if (!rid) return null;
    const act = h.get('next-action');
    return { rid, kind: act ? `action:${act.slice(0, 8)}` : 'page', route: (h.get('x-route') ?? '?').replace(/\d+/g, ':n') };
  } catch { return null; } // outside a request (build, cache fill)
}

function flush(rid: string) {
  const a = live.get(rid);
  if (!a) return;
  live.delete(rid);
  console.log(`PERF ${a.kind} ${a.route} db_calls=${a.n} db_ms=${a.last - a.first}`);
}

function note(w: { rid: string; kind: string; route: string }, start: number, end: number) {
  let a = live.get(w.rid);
  if (!a) {
    a = { kind: w.kind, route: w.route, n: 0, first: start, last: end };
    live.set(w.rid, a);
    // print once, after the response has been sent (also works on Vercel, which waits for after() work)
    try { after(() => flush(w.rid)); } catch { setTimeout(() => flush(w.rid), 2000); }
  }
  a.n++; a.last = Math.max(a.last, end);
}

function make(): PrismaClient {
  const base = trace
    ? new PrismaClient({ log: [{ emit: 'event', level: 'query' }] })
    : new PrismaClient();
  if (trace) (base as any).$on('query', (e: { duration: number; query: string }) => console.log(`DBQ ${Date.now()} ${e.duration} ${e.query.replace(/\s+/g, ' ').slice(0, 90)}`));
  const timed = base.$extends({
    query: {
      async $allOperations({ args, query }) {
        const w = await who();
        const t0 = Date.now();
        try { return await query(args); } finally { if (w) note(w, t0, Date.now()); }
      },
    },
  });
  return timed as unknown as PrismaClient;
}
export const db = g.prisma ?? make();
g.prisma = db;
