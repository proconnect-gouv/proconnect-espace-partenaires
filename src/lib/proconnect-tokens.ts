import { track } from "./log";
import { prisma_espace } from "./prisma";

const CLIENT_ID = process.env.PROCONNECT_CLIENT_ID!;
const CLIENT_SECRET = process.env.PROCONNECT_CLIENT_SECRET!;
const DISCOVERY_URL = process.env.PROCONNECT_DISCOVERY_URL!;
const EXPIRY_MARGIN_SECONDS = 60;

export type ProconnectAccessToken =
  | { kind: "expired" }
  | { kind: "none" }
  | { access_token: string; kind: "valid" };

type StoredTokens = { access_token: string | null; expires_at: number | null };

const tokenSelect = {
  access_token: true,
  expires_at: true,
  id: true,
  refresh_token: true,
} as const;

function usableAccessToken(tokens: StoredTokens) {
  if (!tokens.access_token || !tokens.expires_at) return null;
  return tokens.expires_at > Date.now() / 1000 + EXPIRY_MARGIN_SECONDS ? tokens.access_token : null;
}

function stringField(body: object, key: string) {
  const value: unknown = Reflect.get(body, key);
  return typeof value === "string" ? value : undefined;
}

let tokenEndpoint: Promise<string> | undefined;

function discoverTokenEndpoint() {
  tokenEndpoint ??= fetch(DISCOVERY_URL)
    .then((response) => response.json())
    .then((body: unknown) => {
      const endpoint =
        typeof body === "object" && body ? stringField(body, "token_endpoint") : null;
      if (!endpoint) throw new Error("ProConnect discovery has no token_endpoint");
      return endpoint;
    })
    .catch((error) => {
      tokenEndpoint = undefined;
      throw error;
    });
  return tokenEndpoint;
}

async function refreshTokens(refresh_token: string, userId: string) {
  const response = await fetch(await discoverTokenEndpoint(), {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(
        `${encodeURIComponent(CLIENT_ID)}:${encodeURIComponent(CLIENT_SECRET)}`,
      ).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token }),
    signal: AbortSignal.timeout(5000),
  });
  const body: unknown = await response.json().catch(() => null);
  const fields = typeof body === "object" && body ? body : {};
  const access_token = stringField(fields, "access_token");
  const expires_in: unknown = Reflect.get(fields, "expires_in");
  if (!response.ok || !access_token || typeof expires_in !== "number") {
    track("proconnect.token.refresh_failed", {
      "error.type": stringField(fields, "error") ?? "invalid_response",
      "http.response.status_code": response.status,
      user_id: userId,
    });
    return null;
  }
  track("proconnect.token.refreshed", { user_id: userId });
  return {
    access_token,
    expires_at: Math.floor(Date.now() / 1000) + expires_in,
    id_token: stringField(fields, "id_token"),
    refresh_token: stringField(fields, "refresh_token"),
    scope: stringField(fields, "scope"),
    token_type: stringField(fields, "token_type"),
  };
}

export async function getProconnectAccessToken(userId: string): Promise<ProconnectAccessToken> {
  const account = await prisma_espace.account.findFirst({
    where: { provider: "proconnect", userId },
    orderBy: { expires_at: { sort: "desc", nulls: "last" } },
    select: tokenSelect,
  });
  if (!account) return { kind: "none" };
  const access_token = usableAccessToken(account);
  if (access_token) return { access_token, kind: "valid" };
  if (!account.refresh_token) return { kind: "none" };

  return prisma_espace.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Account" WHERE id = ${account.id} FOR UPDATE`;
      const locked = await tx.account.findUniqueOrThrow({
        where: { id: account.id },
        select: tokenSelect,
      });
      const refreshed_meanwhile = usableAccessToken(locked);
      if (refreshed_meanwhile) return { access_token: refreshed_meanwhile, kind: "valid" };
      if (!locked.refresh_token) return { kind: "expired" };

      const tokens = await refreshTokens(locked.refresh_token, userId);
      if (!tokens) return { kind: "expired" };
      await tx.account.update({ where: { id: account.id }, data: tokens });
      return { access_token: tokens.access_token, kind: "valid" };
    },
    { timeout: 10_000 },
  );
}

export async function clearProconnectTokens(userId: string, access_token: string) {
  await prisma_espace.account.updateMany({
    where: { access_token, provider: "proconnect", userId },
    data: { access_token: null, expires_at: null, refresh_token: null },
  });
}
