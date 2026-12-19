export function isAwsSyncLive(): boolean {
  return Boolean(process.env.AWS_BACKEND_API_URL?.trim());
}

export async function syncEventToAwsBackend(
  eventType: string,
  payload: Record<string, unknown>
): Promise<{ synced: boolean; mode: "live" | "demo" }> {
  const endpoint = process.env.AWS_BACKEND_API_URL?.trim();
  if (!endpoint) {
    return { synced: false, mode: "demo" };
  }

  try {
    const res = await fetch(`${endpoint.replace(/\/$/, "")}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventType, payload, timestamp: new Date().toISOString() }),
    });
    return { synced: res.ok, mode: "live" };
  } catch {
    return { synced: false, mode: "live" };
  }
}
