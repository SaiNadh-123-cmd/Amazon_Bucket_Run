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
    const isLocal =
      url.includes("localhost") ||
      url.includes("127.0.0.1") ||
      url.includes("sslmode=disable");
    globalThis.__agsPgPool = new Pool({
      connectionString: url,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_500,
      ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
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
