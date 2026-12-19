import { Pool } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __agsPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __agsPgStatus: { checkedAt: number; available: boolean } | undefined;
}

export function getDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url || url.includes("YOUR_POSTGRES_PASSWORD")) return null;
  return url;
}

export function getPgPool(): Pool | null {
  const url = getDatabaseUrl();
  if (!url) return null;

  if (!globalThis.__agsPgPool) {
    globalThis.__agsPgPool = new Pool({
      connectionString: url,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 2_500,
    });
  }
  return globalThis.__agsPgPool;
}

export async function isPostgresAvailable(): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) return false;

  const now = Date.now();
  const cached = globalThis.__agsPgStatus;
  if (cached && now - cached.checkedAt < 15_000) {
    return cached.available;
  }

  try {
    await pool.query("select 1 from companies limit 1");
    globalThis.__agsPgStatus = { checkedAt: now, available: true };
    return true;
  } catch {
    globalThis.__agsPgStatus = { checkedAt: now, available: false };
    return false;
  }
}
