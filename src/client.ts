import { authHeader } from "./auth.js";

export async function getJson(url: string, token: string): Promise<unknown> {
  const resp = await fetch(url, { headers: authHeader(token) });
  console.log(`GET ${url} -> ${resp.status}`);
  if (!resp.ok) {
    const text = await resp.text();
    console.log("  BODY:", text.slice(0, 800));
    throw new Error(`GET ${url} failed (${resp.status})`);
  }
  return resp.json() as Promise<unknown>;
}

export async function postJson(
  url: string,
  token: string,
  payload: unknown,
  label?: string
): Promise<unknown> {
  const resp = await fetch(url, {
    method: "POST",
    headers: { ...authHeader(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  console.log(`${label ?? "POST"} ${url} -> ${resp.status}`);
  if (!resp.ok) {
    const text = await resp.text();
    console.log("  BODY:", text.slice(0, 1200));
    throw new Error(`${label ?? "POST"} ${url} failed (${resp.status}): ${text.slice(0, 300)}`);
  }
  return resp.json() as Promise<unknown>;
}

export async function postJsonRaw(
  url: string,
  token: string,
  payload: unknown,
  label?: string
): Promise<Response> {
  const resp = await fetch(url, {
    method: "POST",
    headers: { ...authHeader(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  console.log(`${label ?? "POST"} ${url} -> ${resp.status}`);
  if (resp.status >= 400) {
    const cloned = resp.clone();
    const text = await cloned.text();
    console.log("  BODY:", text.slice(0, 1200));
  }
  return resp;
}
