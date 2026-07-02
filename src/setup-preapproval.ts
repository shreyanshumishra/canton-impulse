import { getToken } from "./auth.js";
import { postJsonRaw } from "./client.js";
import { ADMIN_BASE, LEDGER_JSON_SYNC, PREAPPROVAL_PROPOSAL, USER_ID } from "./config.js";
import type { Command, SubmitAndWaitRequest } from "./types.js";

export interface PreapprovalSetup {
  success: boolean;
  contractId?: string;
  error?: string;
}

export async function setupPreapproval(
  token: string,
  partyId: string
): Promise<PreapprovalSetup> {
  // Fetch DSO party (instrument admin / provider context)
  let dsoParty: string | undefined;
  try {
    const resp = await fetch(`${ADMIN_BASE}/v0/scan-proxy/dso-party-id`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      const data = (await resp.json()) as Record<string, unknown>;
      dsoParty = (data.dso_party_id ?? data.dsoPartyId) as string;
      console.log("DSO party:", dsoParty);
    }
  } catch {
    console.log("Could not fetch DSO party");
  }

  let provider: string | undefined;
  try {
    const resp = await fetch(`${ADMIN_BASE}/v0/validator-user`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      const data = (await resp.json()) as Record<string, unknown>;
      provider = (data.party_id ?? data.partyId) as string;
      console.log("Validator operator party:", provider);
    }
  } catch {
    console.log("Could not fetch validator operator party");
  }

  const commandId = `preapproval-${crypto.randomUUID()}`;

  const createArgs: Record<string, unknown> = {
    receiver: partyId,
    provider: provider ?? "",
  };

  const commands: Command[] = [
    {
      CreateCommand: {
        templateId: PREAPPROVAL_PROPOSAL,
        createArguments: createArgs,
      },
    },
  ];

  const payload: SubmitAndWaitRequest = {
    commands,
    commandId,
    userId: USER_ID,
    actAs: [partyId, provider].filter(Boolean) as string[],
    readAs: [partyId, provider ?? ""].filter(Boolean),
  };

  console.log("\nSubmitting TransferPreapprovalProposal with args:", JSON.stringify(createArgs));

  const resp = await postJsonRaw(
    `${LEDGER_JSON_SYNC}/v2/commands/submit-and-wait`,
    token,
    payload,
    "PREAPPROVAL"
  );

  if (resp.ok) {
    const body = (await resp.json()) as Record<string, unknown>;
    console.log("Preapproval result keys:", Object.keys(body));
    const cid = (body.contractId ?? body.contract_id) as string | undefined;
    return { success: true, contractId: cid };
  }

  return { success: false, error: `Preapproval creation failed (${resp.status}) — see body logged above` };
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("setup-preapproval.ts");
if (isMain) {
  const partyId = process.argv[2] || process.env.PARTY_ID;
  if (!partyId) {
    console.error("Usage: tsx src/setup-preapproval.ts <partyId>");
    console.error("Or set PARTY_ID in .env");
    process.exit(1);
  }
  const tok = (await getToken()).accessToken;
  const result = await setupPreapproval(tok, partyId);
  console.log("\nResult:", JSON.stringify(result, null, 2));
}
