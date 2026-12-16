import { PrismaClient } from '@prisma/client';
// One PrismaClient per server instance (reused by every request / hot reload), so connections are not reopened each time.
// DB_TRACE=1 (diagnostics only, off by default) prints one line per SQL statement: "DBQ <time> <ms> <sql>".
const g = globalThis as unknown as { prisma?: PrismaClient };
const trace = process.env.DB_TRACE === '1';
function make(): PrismaClient {
  if (!trace) return new PrismaClient();
  const c = new PrismaClient({ log: [{ emit: 'event', level: 'query' }] });
  (c as any).$on('query', (e: { duration: number; query: string }) => console.log(`DBQ ${Date.now()} ${e.duration} ${e.query.replace(/\s+/g, ' ').slice(0, 90)}`));
  return c as unknown as PrismaClient;
}
export const db = g.prisma ?? make();
g.prisma = db;
