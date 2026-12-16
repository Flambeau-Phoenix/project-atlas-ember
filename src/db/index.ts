import { Pool } from "pg";

const CONNECT_MS = 4_000;
const QUERY_MS = 3_000;

const globalForDb = globalThis as typeof globalThis & {
  __emberPostgresqlPool?: Pool;
};

function databaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  return url || null;
}

export function isPostgresConfigured() {
  return Boolean(databaseUrl());
}

function attachPoolSafety(pool: Pool) {
  pool.on("error", () => {
    /* Background client errors must not crash the Node process. */
  });
}

export function getPool(): Pool | null {
  const url = databaseUrl();
  if (!url) return null;
  if (globalForDb.__emberPostgresqlPool) return globalForDb.__emberPostgresqlPool;
  const pool = new Pool({
    connectionString: url,
    connectionTimeoutMillis: CONNECT_MS,
    idleTimeoutMillis: 10_000,
    max: 4,
  });
  attachPoolSafety(pool);
  if (process.env.NODE_ENV !== "production") {
    globalForDb.__emberPostgresqlPool = pool;
  }
  return pool;
}

export async function pingPostgres(): Promise<"connected" | "unavailable"> {
  const pool = getPool();
  if (!pool) return "unavailable";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const query = pool.query("select 1 as ok");
    const raced = Promise.race([
      query,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("postgres_query_timeout")), QUERY_MS);
      }),
    ]);
    await raced;
    return "connected";
  } catch {
    return "unavailable";
  } finally {
    if (timer) clearTimeout(timer);
  }
}