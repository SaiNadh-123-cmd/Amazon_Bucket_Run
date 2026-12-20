export const AWS_DB_URL = (
  process.env.AWS_DB ||
  process.env.NEXT_PUBLIC_AWS_DB ||
  "https://4ggflvskog.execute-api.ap-south-1.amazonaws.com"
).replace(/\/+$/, "");

export interface AwsPlace {
  id: string;
  name: string;
  type: "collection" | "shelter";
  area: string;
  blankets: number;
  jackets: number;
  needsVersion?: number;
  updatedAt: string;
}

export interface AwsBundle {
  id: string;
  fromPlaceId: string;
  fromName: string;
  toShelterId: string;
  toName: string;
  blankets: number;
  jackets: number;
  status: "open" | "claimed" | "delivered";
  claimedBy?: string;
  claimedAt?: string;
  shelterVersionAtClaim?: number;
  needsChanged?: boolean;
  shelterNeedsNow?: { blankets: number; jackets: number };
  deliveredAt?: string;
  extra?: { blankets: number; jackets: number };
  createdAt: string;
}

export interface AwsPlacesResponse {
  collectionPoints: AwsPlace[];
  shelters: AwsPlace[];
}

export async function awsFetch<T>(
  path: string,
  init?: RequestInit
): Promise<{ status: number; ok: boolean; data: T }> {
  const res = await fetch(`${AWS_DB_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, ok: res.ok, data };
}
