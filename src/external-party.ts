/**
 * External party setup via validator Admin API topology flow.
 *
 * Path: /v0/admin/external-party/topology/{generate,submit}
 * (NOT setup-proposal — per the sheet instructions)
 *
 * Requires ed25519 key pair: the client signs topology transaction hashes
 * locally, proving control of the key before the party is registered.
 */
import { getToken, authHeader } from "./auth.js";
import { postJson } from "./client.js";
import { ADMIN_BASE } from "./config.js";

export interface ExternalPartyResult {
  partyId?: string;
  publicKeyHex: string;
  privateKeyHex: string;
}

export async function setupExternalParty(
  token: string,
  hint = "hackathon-ext"
): Promise<ExternalPartyResult> {
  // Generate ed25519 key pair using Web Crypto API (Node 20+)
  const keyPair = await crypto.subtle.generateKey(
    { name: "Ed25519" },
    true,
    ["sign", "verify"]
  );

  const pubKeyRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", keyPair.publicKey)
  );
  const privKeyRaw = new Uint8Array(
    await crypto.subtle.exportKey("pkcs8", keyPair.privateKey)
  );

  const pubHex = Buffer.from(pubKeyRaw).toString("hex");
  const privHex = Buffer.from(privKeyRaw).toString("hex");

  console.log("ed25519 public key (hex):", pubHex);

  // Step 1: Generate topology transactions
  const genPayload = {
    party_hint: hint,
    public_key: pubHex,
  };

  const gen = (await postJson(
    `${ADMIN_BASE}/v0/admin/external-party/topology/generate`,
    token,
    genPayload,
    "EXT_GENERATE"
  )) as Record<string, unknown>;

  const partyId = gen.party_id as string | undefined;
  const txs = (gen.topology_txs ?? []) as Record<string, unknown>[];

  console.log("Generated party_id:", partyId);
  console.log("Num topology txs:", txs.length);

  // Step 2: Sign each transaction hash
  const signed: Record<string, unknown>[] = [];
  for (const t of txs) {
    const txB64 = t.topology_tx as string;
    const hashHex = t.hash as string;
    const hashBytes = Buffer.from(hashHex, "hex");

    const sigBytes = await crypto.subtle.sign(
      { name: "Ed25519" },
      keyPair.privateKey,
      hashBytes
    );

    signed.push({
      topology_tx: txB64,
      signed_hash: Buffer.from(sigBytes).toString("hex"),
    });
  }

  // Step 3: Submit signed topology txs
  const subPayload = {
    public_key: pubHex,
    signed_topology_txs: signed,
  };

  const out = (await postJson(
    `${ADMIN_BASE}/v0/admin/external-party/topology/submit`,
    token,
    subPayload,
    "EXT_SUBMIT"
  )) as Record<string, unknown>;

  const resultPartyId = (out.party_id ?? out.partyId) as string | undefined;
  console.log("SUBMIT result party_id:", resultPartyId);

  return {
    partyId: resultPartyId,
    publicKeyHex: pubHex,
    privateKeyHex: privHex,
  };
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("external-party.ts");
if (isMain) {
  const tok = (await getToken()).accessToken;
  const result = await setupExternalParty(tok, process.argv[2] ?? "hackathon-ext");
  console.log("\nExternal party set up successfully.");
  console.log("Party ID:", result.partyId);
  console.log("Private key (hex):", result.privateKeyHex);
  console.log("Save this key if you want to reuse the party.");
}
