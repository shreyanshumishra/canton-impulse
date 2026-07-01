import { getToken } from "./auth.js";
import { postJson } from "./client.js";
import { ADMIN_BASE } from "./config.js";

export interface AllocatePartyResult {
  partyId?: string;
  userId?: string;
  displayName?: string;
}

export async function allocateParty(
  token: string,
  hint = "hackathon-party"
): Promise<AllocatePartyResult> {
  const out = (await postJson(
    `${ADMIN_BASE}/v0/admin/users`,
    token,
    { name: hint },
    "ALLOCATE"
  )) as Record<string, unknown>;

  const result: AllocatePartyResult = {
    partyId: (out.partyId ?? out.party_id ?? out.id) as string | undefined,
    userId: out.userId as string | undefined,
    displayName: out.displayName as string | undefined,
  };
  console.log("PARTY_ID:", result.partyId);
  return result;
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("allocate-party.ts");
if (isMain) {
  const tok = (await getToken()).accessToken;
  const result = await allocateParty(tok, process.argv[2] ?? "hackathon-party");
  console.log("Allocation result:", JSON.stringify(result, null, 2));
  // Print the partyId so you can copy it to .env
  if (result.partyId) {
    console.log(`\nSet PARTY_ID=${result.partyId} in .env`);
  }
}
