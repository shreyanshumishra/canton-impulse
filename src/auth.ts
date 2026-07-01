import { IDP_BASE_URL, REALM, CLIENT_ID, CLIENT_SECRET } from "./config.js";
import type { AuthToken } from "./types.js";

export async function getToken(): Promise<AuthToken> {
  const url = `${IDP_BASE_URL}/realms/${REALM}/protocol/openid-connect/token`;
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
  });

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Auth failed (${resp.status}): ${text.slice(0, 300)}`);
  }

  const data = (await resp.json()) as Record<string, unknown>;
  return {
    accessToken: data.access_token as string,
    expiresIn: Number(data.expires_in ?? 600),
  };
}

export function authHeader(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("auth.ts");
if (isMain) {
  const tok = await getToken();
  console.log("Got token, expires_in:", tok.expiresIn);
  console.log("token[:40]:", tok.accessToken.slice(0, 40), "...");
}
