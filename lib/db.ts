import { PrismaClient } from '@prisma/client';
// One PrismaClient per server instance (reused by every request / hot reload), so connections are not reopened each time.
const g = globalThis as unknown as { prisma?: PrismaClient };
export const db = g.prisma ?? new PrismaClient();
g.prisma = db;
