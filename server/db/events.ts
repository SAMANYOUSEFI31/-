import {
  prisma,
  isPrismaAvailable,
  memoryStore,
  saveLocalStore,
  DBProductEvent,
} from './base.js';

interface ProductEventRow {
  id: string;
  userId?: string | null;
  name: string;
  props?: unknown;
  clientTs: Date | string;
  serverTs: Date | string;
  sessionId?: string | null;
  appVersion?: string | null;
}

function mapPrismaEvent(row: ProductEventRow): DBProductEvent {
  return {
    id: row.id,
    userId: row.userId ?? null,
    name: row.name,
    props:
      row.props && typeof row.props === 'object' && !Array.isArray(row.props)
        ? (row.props as Record<string, boolean | number | string>)
        : {},
    clientTs: row.clientTs instanceof Date ? row.clientTs.toISOString() : row.clientTs,
    serverTs: row.serverTs instanceof Date ? row.serverTs.toISOString() : row.serverTs,
    sessionId: row.sessionId ?? null,
    appVersion: row.appVersion ?? null,
  };
}

export interface CreateProductEventInput {
  userId: string;
  name: string;
  props: Record<string, boolean | number | string>;
  clientTs: Date | string;
  sessionId?: string | null;
  appVersion?: string | null;
}

/**
 * Persist a batch of product events for an authenticated user.
 * Dual-backend: Prisma when available, otherwise memory/file store.
 */
export async function createProductEvents(
  events: CreateProductEventInput[]
): Promise<DBProductEvent[]> {
  if (!events.length) return [];

  const now = new Date();
  const prepared = events.map((event, index) => {
    const clientTs =
      event.clientTs instanceof Date ? event.clientTs : new Date(event.clientTs);
    return {
      id: `evt-${Date.now()}-${index}-${Math.floor(Math.random() * 100000)}`,
      userId: event.userId,
      name: event.name,
      props: event.props,
      clientTs,
      serverTs: now,
      sessionId: event.sessionId ?? null,
      appVersion: event.appVersion ?? null,
    };
  });

  if (isPrismaAvailable && prisma) {
    try {
      await prisma.productEvent.createMany({
        data: prepared.map((row) => ({
          id: row.id,
          userId: row.userId,
          name: row.name,
          props: row.props,
          clientTs: row.clientTs,
          serverTs: row.serverTs,
          sessionId: row.sessionId,
          appVersion: row.appVersion,
        })),
      });
      return prepared.map((row) => ({
        ...row,
        clientTs: row.clientTs.toISOString(),
        serverTs: row.serverTs.toISOString(),
      }));
    } catch (e: unknown) {
      console.warn('[Database] Prisma createProductEvents failed, falling back to local store:', e);
    }
  }

  if (!Array.isArray(memoryStore.productEvents)) {
    memoryStore.productEvents = [];
  }

  const localRows: DBProductEvent[] = prepared.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.name,
    props: row.props,
    clientTs: row.clientTs.toISOString(),
    serverTs: row.serverTs.toISOString(),
    sessionId: row.sessionId,
    appVersion: row.appVersion,
  }));

  memoryStore.productEvents.push(...localRows);
  saveLocalStore();
  return localRows;
}

export async function listProductEventsForUser(
  userId: string,
  limit = 100
): Promise<DBProductEvent[]> {
  const capped = Math.max(1, Math.min(limit, 500));

  if (isPrismaAvailable && prisma) {
    try {
      const rows = await prisma.productEvent.findMany({
        where: { userId },
        orderBy: { serverTs: 'desc' },
        take: capped,
      });
      return rows.map(mapPrismaEvent);
    } catch (e: unknown) {
      console.warn('[Database] Prisma listProductEventsForUser failed, falling back to local store:', e);
    }
  }

  if (!Array.isArray(memoryStore.productEvents)) return [];
  return memoryStore.productEvents
    .filter((e) => e.userId === userId)
    .sort((a, b) => String(b.serverTs).localeCompare(String(a.serverTs)))
    .slice(0, capped);
}

/** Memory-store cascade helper used by deleteUser fallback. */
export function deleteProductEventsForUser(userId: string): number {
  if (!Array.isArray(memoryStore.productEvents)) {
    memoryStore.productEvents = [];
    return 0;
  }
  const before = memoryStore.productEvents.length;
  memoryStore.productEvents = memoryStore.productEvents.filter((e) => e.userId !== userId);
  return before - memoryStore.productEvents.length;
}
