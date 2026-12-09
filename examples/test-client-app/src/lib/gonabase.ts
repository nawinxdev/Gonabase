const GONABASE_URL =
  process.env.NEXT_PUBLIC_GONABASE_URL || "http://localhost:5000";
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_GONABASE_PUBLISHABLE_KEY || "";
const SECRET_KEY = process.env.GONABASE_SECRET_KEY || "";

export interface GoNaBaseResponse<T> {
  status: "success" | "error";
  data?: T;
  message?: string;
  code?: string;
}

export async function sdkVerifyToken(token: string) {
  const res = await fetch(`${GONABASE_URL}/api/v1/sdk/v1/auth/verify-token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": SECRET_KEY,
    },
    body: JSON.stringify({ token }),
    cache: "no-store",
  });
  const json = (await res.json()) as GoNaBaseResponse<{
    valid: boolean;
    claims: {
      userId: string;
      sessionId: string;
      email: string;
      emailVerified: boolean;
      orgId: string | null;
      orgRole: string | null;
    };
  }>;
  return { ok: res.ok, status: res.status, body: json };
}

export async function sdkGetUser(userId: string) {
  const res = await fetch(
    `${GONABASE_URL}/api/v1/sdk/v1/users/${encodeURIComponent(userId)}`,
    {
      method: "GET",
      headers: {
        "X-API-Key": SECRET_KEY,
      },
      cache: "no-store",
    },
  );
  const json = (await res.json()) as GoNaBaseResponse<{
    user: Record<string, unknown>;
  }>;
  return { ok: res.ok, status: res.status, body: json };
}

export async function sdkGetAppConfig() {
  const res = await fetch(`${GONABASE_URL}/api/v1/sdk/v1/app-config`, {
    method: "GET",
    headers: {
      "X-GoNaBase-Publishable-Key": PUBLISHABLE_KEY,
    },
    cache: "no-store",
  });
  const json = (await res.json()) as GoNaBaseResponse<Record<string, unknown>>;
  return { ok: res.ok, status: res.status, body: json };
}
