// src/lib/db.ts
import { PrismaClient } from '@prisma/client';

const globalForPrisma = global as unknown as { prisma?: PrismaClient };

function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma || (process.env.NODE_ENV !== 'production' && !(globalForPrisma.prisma as any).activity)) {
    if (globalForPrisma.prisma) {
      try {
        (globalForPrisma.prisma as any).$disconnect?.();
      } catch {}
    }
    const devLogs: ('query' | 'error' | 'warn')[] =
      process.env.PRISMA_LOG_QUERIES === 'true'
        ? ['query', 'error', 'warn']
        : ['error', 'warn'];

    globalForPrisma.prisma = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? devLogs : ['error'],
    });
  }
  return globalForPrisma.prisma;
}

export const db = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const instance = getPrismaClient() as any;
    const value = instance[prop];
    if (typeof value === 'function') {
      return value.bind(instance);
    }
    return value;
  },
});


