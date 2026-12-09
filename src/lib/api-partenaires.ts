import crypto from "crypto";
import { track } from "./log";
import { clearProconnectTokens, getProconnectAccessToken } from "./proconnect-tokens";
import { SessionUser } from "./session";

const API_SECRET = process.env.PCDB_API_SECRET!;
const API_URL = process.env.PCDB_API_URL!;
const OBJECT_ID = /^[0-9a-f]{24}$/i;
const TOKEN_PROBE_TIMEOUT_MS = 5000;

type AuthChoice =
  | { accessToken: string; reason: "token_verified" }
  | {
      accessToken: null;
      errorType?: string;
      reason: "no_token" | "probe_timeout" | "probe_unreachable" | `probe_status_${number}`;
    };

type Sent = { detail?: string; response: Response };

function errorType(error: unknown) {
  if (!(error instanceof Error)) return typeof error;
  const code: unknown =
    typeof error.cause === "object" && error.cause ? Reflect.get(error.cause, "code") : undefined;
  return typeof code === "string" ? code : error.name;
}

function oidcClientPath(id: string) {
  if (!OBJECT_ID.test(id)) throw new OidcClientNotFoundError("Invalid oidc client id");
  return `/api/oidc_clients/${id}`;
}

export class OidcClientNotFoundError extends Error {}

export class ProconnectSessionExpiredError extends Error {}

export interface OidcClient {
  _id?: string;
  name: string;
  email: string;
  redirect_uris: string[];
  post_logout_redirect_uris: string[];
  collaborators: string[];
  id_token_signed_response_alg: string;
  userinfo_signed_response_alg: string | null;
  active: boolean;
  client_secret?: string;
  key?: string;

  // Not sure we need to expose the following fields:
  site?: string[];
  entityId?: string;
  scopes?: string[];
  claims?: string[];
  IPServerAddressesAndRanges?: string[];
  credentialsFlow?: boolean;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
  type?: string;
  jwks_uri?: string;
}

export class ApiPartenairesClient {
  private generateSignature(timestamp: string, method: string, path: string, body?: string) {
    const message = body
      ? `${timestamp}:${method}:${path}:${body}`
      : `${timestamp}:${method}:${path}`;
    return crypto.createHmac("sha256", API_SECRET).update(message).digest("hex");
  }

  private async send({
    accessToken,
    body,
    method,
    path,
    signal,
    user,
  }: {
    accessToken: string | null;
    body: string | undefined;
    method: string;
    path: string;
    signal?: AbortSignal;
    user: SessionUser;
  }): Promise<Sent> {
    let url: URL;
    let headers: Record<string, string>;
    if (accessToken) {
      url = new URL(`${API_URL}${path}`);
      headers = { Authorization: `Bearer ${accessToken}` };
    } else {
      const signedPath = `${path}?email=${user.email}`;
      const timestamp = Math.floor(Date.now() / 1000).toString();
      url = new URL(`${API_URL}${signedPath}`);
      headers = {
        "X-Signature": this.generateSignature(timestamp, method, signedPath, body),
        "X-Timestamp": timestamp,
      };
    }

    if (body) {
      headers["Content-Type"] = "application/json";
    }

    const request_fields = {
      auth_method: accessToken ? "bearer" : "signature",
      "http.request.method": method,
      "server.address": url.hostname,
      "server.port": Number(url.port) || (url.protocol === "https:" ? 443 : 80),
      "url.path": url.pathname,
      user_id: user.id,
    };
    track("api_partenaires.request.started", request_fields);
    const start = performance.now();
    const response = await fetch(url, {
      method,
      headers,
      body,
      signal,
    });
    const duration_ms = Math.round(performance.now() - start);

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      track("api_partenaires.request.failed", {
        ...request_fields,
        detail: error.detail,
        duration_ms,
        "http.response.status_code": response.status,
      });
      return { detail: error.detail, response };
    }

    track("api_partenaires.request.completed", {
      ...request_fields,
      duration_ms,
      "http.response.status_code": response.status,
    });
    return { response };
  }

  private async chooseAuth(user: SessionUser): Promise<AuthChoice> {
    const token = await getProconnectAccessToken(user.id);
    if (token.kind === "expired") throw new ProconnectSessionExpiredError();
    if (token.kind === "none") return { accessToken: null, reason: "no_token" };

    let probe: Sent;
    try {
      probe = await this.send({
        accessToken: token.access_token,
        body: undefined,
        method: "GET",
        path: "/api/me",
        signal: AbortSignal.timeout(TOKEN_PROBE_TIMEOUT_MS),
        user,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        return { accessToken: null, reason: "probe_timeout" };
      }
      return { accessToken: null, errorType: errorType(error), reason: "probe_unreachable" };
    }
    if (probe.response.ok) {
      await probe.response.body?.cancel();
      return { accessToken: token.access_token, reason: "token_verified" };
    }
    if (/error="invalid_token"/.test(probe.response.headers.get("WWW-Authenticate") ?? "")) {
      await clearProconnectTokens(user.id, token.access_token);
      throw new ProconnectSessionExpiredError();
    }
    return { accessToken: null, reason: `probe_status_${probe.response.status}` };
  }

  private async request<T>(
    method: string,
    path: string,
    user: SessionUser,
    requestData?: Partial<OidcClient>,
  ): Promise<T> {
    const body = requestData ? JSON.stringify(requestData) : undefined;
    const choice = await this.chooseAuth(user);
    const { accessToken } = choice;
    const decision_fields = { "http.request.method": method, "url.path": path, user_id: user.id };
    track("api_partenaires.auth.selected", {
      ...decision_fields,
      auth_method: accessToken ? "bearer" : "signature",
      ...(choice.accessToken === null && choice.errorType
        ? { "error.type": choice.errorType }
        : {}),
      reason: choice.reason,
    });

    let sent = await this.send({ accessToken, body, method, path, user });
    const tokenRefused =
      sent.response.status === 401 ||
      (sent.response.status === 503 && sent.detail === "Identity provider unavailable");
    if (accessToken && tokenRefused) {
      track("api_partenaires.auth.selected", {
        ...decision_fields,
        auth_method: "signature",
        reason: `token_refused_status_${sent.response.status}`,
      });
      sent = await this.send({ accessToken: null, body, method, path, user });
    }

    if (sent.response.status === 404) throw new OidcClientNotFoundError(sent.detail);
    if (!sent.response.ok) throw new Error(sent.detail || "API request failed");
    return sent.response.json();
  }

  async listOidcClients(user: SessionUser): Promise<OidcClient[]> {
    return this.request("GET", "/api/oidc_clients", user);
  }

  async getOidcClient(id: string, user: SessionUser): Promise<OidcClient> {
    return this.request("GET", oidcClientPath(id), user);
  }

  async createOidcClient(user: SessionUser, data: Partial<OidcClient>): Promise<OidcClient> {
    return this.request("POST", "/api/oidc_clients", user, data);
  }

  async updateOidcClient(
    id: string,
    user: SessionUser,
    data: Partial<OidcClient>,
  ): Promise<OidcClient> {
    return this.request("PATCH", oidcClientPath(id), user, data);
  }

  async deleteOidcClient(id: string, user: SessionUser): Promise<{ deleted: boolean }> {
    return this.request("DELETE", oidcClientPath(id), user);
  }
}

export const apiPartenairesClient = new ApiPartenairesClient();
