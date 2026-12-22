/** A scratch schema with every migration, on a local or CI PostgreSQL. Never a remote database. */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

export interface ScratchDb {
  db: PrismaClient;
  drop: () => Promise<void>;
}

function baseUrl(): string {
  return (
    process.env.TEST_DATABASE_URL ||
    process.env.DISPOSABLE_DATABASE_URL ||
    (process.env.CI
      ? 'postgresql://postgres:postgrespassword@localhost:5432/postgres'
      : 'postgresql://postgres@127.0.0.1:54332/postgres')
  );
}

/** Null when no local PostgreSQL answers. In CI that is a failure: these tests must never skip there. */
export async function openScratchDb(prefix: string): Promise<ScratchDb | null> {
  const base = new URL(baseUrl());
  const probe = new PrismaClient({ datasourceUrl: base.toString() });
  try {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw new Error(`not a local database: ${base.hostname}`);
    await probe.$queryRawUnsafe('SELECT 1');
  } catch (error) {
    if (process.env.CI) throw error;
    return null;
  } finally {
    await probe.$disconnect().catch(() => undefined);
  }

  const schema = `${prefix}_${process.pid}_${Date.now()}`;
  base.searchParams.set('schema', schema);
  const url = base.toString();
  const res = spawnSync(process.execPath, [path.resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
    encoding: 'utf-8',
  });
  if (res.status !== 0) throw new Error(`migrate deploy failed: ${(res.stderr || res.stdout).slice(-800)}`);
  const db = new PrismaClient({ datasourceUrl: url, log: [{ emit: 'event', level: 'query' }] });
  return {
    db,
    drop: async () => {
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
      await db.$disconnect().catch(() => undefined);
    },
  };
}
