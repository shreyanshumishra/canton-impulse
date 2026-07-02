import { getToken } from "./auth.js";
import { postJson, postJsonRaw } from "./client.js";
import { ADMIN_BASE, LEDGER_JSON_SYNC, TRANSFER_INSTRUCTION_INTERFACE, USER_ID } from "./config.js";
import { checkAcs } from "./check-acs.js";
import type { Command, DisclosedContract, SubmitAndWaitRequest } from "./types.js";

export interface AcceptTransferResult {
  foundInstruction: boolean;
  contextFetched: boolean;
  accepted: boolean;
  contractId?: string;
  updateId?: string;
  holdingAfterAccept?: number;
}

function normalizeDisclosed(dc: Record<string, unknown>): DisclosedContract {
  return {
    templateId: (dc.templateId ?? dc.template_id ?? "") as string,
    contractId: (dc.contractId ?? dc.contract_id ?? "") as string,
    createdEventBlob: (dc.createdEventBlob ?? dc.created_event_blob ?? "") as string,
    synchronizerId: (dc.synchronizerId ?? dc.synchronizer_id ?? dc.domainId ?? dc.domain_id ?? "") as string,
  };
}

export async function acceptTransfer(
  token: string,
  partyId: string,
  instructionCid: string | null | undefined
): Promise<AcceptTransferResult> {
  const result: AcceptTransferResult = {
    foundInstruction: false,
    contextFetched: false,
    accepted: false,
  };

  // 1) Find the instruction contractId if not provided
  let cid = instructionCid;
  if (!cid) {
    const acs = await checkAcs(token, partyId);
    cid = acs.instructionContractId;
    result.foundInstruction = !!cid;
    if (!cid) {
      console.log("No AmuletTransferInstruction found in ACS.");
      return result;
    }
  } else {
    result.foundInstruction = true;
  }

  console.log("Instruction contractId:", cid);
  result.contractId = cid;

  // 2) Fetch accept choice context from registry scan-proxy
  const contextUrls = [
    `${ADMIN_BASE}/v0/scan-proxy/registry/transfer-instruction/v1/${cid}/choice-contexts/accept`,
    `${ADMIN_BASE}/v0/scan-proxy/transfer-instruction/v1/${cid}/choice-contexts/accept`,
  ];

  let contextData: Record<string, unknown> = {};
  let disclosed: DisclosedContract[] = [];

  for (const url of contextUrls) {
    try {
      const resp = await postJsonRaw(url, token, {}, "CONTEXT_FETCH");
      if (resp.ok) {
        const body = (await resp.json()) as Record<string, unknown>;
        const cc = (body.choiceContext ?? body.choice_context ?? body) as Record<string, unknown>;
        contextData = (cc.choiceContextData ?? cc.choice_context_data ?? {}) as Record<string, unknown>;
        const rawDisclosed = (cc.disclosedContracts ?? cc.disclosed_contracts ?? []) as Record<string, unknown>[];
        disclosed = rawDisclosed.map(normalizeDisclosed);
        result.contextFetched = true;
        console.log("Context data keys:", Object.keys(contextData));
        console.log("Disclosed contracts:", disclosed.length);
        break;
      }
    } catch {
      continue;
    }
  }

  if (!result.contextFetched) {
    console.log("Could not fetch choice context from any scan-proxy URL. Accept may fail.");
  }

  // 3) Exercise TransferInstruction_Accept
  const commandId = `accept-${crypto.randomUUID()}`;

  const commands: Command[] = [
    {
      ExerciseCommand: {
        templateId: TRANSFER_INSTRUCTION_INTERFACE,
        contractId: cid,
        choice: "TransferInstruction_Accept",
        choiceArgument: {
          extraArgs: {
            context: { values: contextData },
            meta: { values: {} },
          },
        },
      },
    },
  ];

  const payload: SubmitAndWaitRequest = {
    commands,
    commandId,
    userId: USER_ID,
    actAs: [partyId],
    readAs: [partyId],
  };

  if (disclosed.length > 0) {
    payload.disclosedContracts = disclosed;
  }

  console.log("\nSubmitting TransferInstruction_Accept...");
  const resp = await postJsonRaw(
    `${LEDGER_JSON_SYNC}/v2/commands/submit-and-wait`,
    token,
    payload,
    "ACCEPT"
  );

  if (resp.ok) {
    const body = (await resp.json()) as Record<string, unknown>;
    result.accepted = true;
    result.updateId = (body.updateId ?? body.update_id) as string;
    console.log("\n*** COINS ACCEPTED! ***");
    console.log("Update ID:", result.updateId);

    // Re-check ACS to see Holding balance
    console.log("\nRe-checking ACS after accept...");
    const acsAfter = await checkAcs(token, partyId);
    result.holdingAfterAccept = acsAfter.holdingContracts;
  } else {
    const text = await resp.text();
    console.log("\nAccept failed:", text.slice(0, 600));
  }

  return result;
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("accept-transfer.ts");
if (isMain) {
  const partyId = process.argv[2] || process.env.PARTY_ID;
  if (!partyId) {
    console.error("Usage: tsx src/accept-transfer.ts <partyId> [instructionCid]");
    process.exit(1);
  }
  const instructionCid = process.argv[3];
  const tok = (await getToken()).accessToken;
  const result = await acceptTransfer(tok, partyId, instructionCid);
  console.log("\nAccept result:", JSON.stringify(result, null, 2));
}
