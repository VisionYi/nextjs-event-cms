import 'server-only';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { Pool } from 'pg';
import contractJson from './contract.json';
import type { Contract } from './contract.d';

// Prisma 8 透過自管 Pool 保留連線上限、逾時及背景錯誤處理。
const poolGlobal = globalThis as typeof globalThis & { memoirPool?: Pool };

export function getPool(): Pool {
  if (!poolGlobal.memoirPool) {
    if (!process.env.PGPASSWORD || !process.env.PGUSER || process.env.PGUSER === process.env.DB_ADMIN_USER) {
      throw new Error('Database runtime configuration missing');
    }
    const pool = new Pool({
      max: 5, connectionTimeoutMillis: 1000, idleTimeoutMillis: 30000, query_timeout: 4000,
    });

    pool.on('error', () => console.error('Database idle connection error'));
    poolGlobal.memoirPool = pool;
  }

  return poolGlobal.memoirPool;
}

const contract = contractFromJson<Contract>(contractJson);

function createDb() {
  return postgres({ contract, pg: getPool() });
}

// Next.js Fast Refresh keeps globals alive when the generated contract changes.
const contractVersion = `${contractJson.storage.storageHash}:${contractJson.profileHash}`;
const prismaGlobal = globalThis as typeof globalThis & {
  memoirPrismaClient?: { contractVersion: string; db: ReturnType<typeof createDb> };
};

export function getDb() {
  if (prismaGlobal.memoirPrismaClient?.contractVersion !== contractVersion) {
    prismaGlobal.memoirPrismaClient = { contractVersion, db: createDb() };
  }

  return prismaGlobal.memoirPrismaClient.db;
}
