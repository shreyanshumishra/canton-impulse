import { getToken } from "./auth.js";
import { getJson, postJson } from "./client.js";
import { LEDGER_JSON_SYNC, HOLDING_INTERFACE } from "./config.js";
import type { AcsRequest } from "./types.js";

export interface AcsCheckResult {
  offset: string;
  wildcardCount: number;
  templateBreakdown: Record<string, number>;
  holdingContracts: number;
  instructionContractId: string | null;
}

export async function checkAcs(
  token: string,
  partyId: string
): Promise<AcsCheckResult> {
  const end = (await getJson(
    `${LEDGER_JSON_SYNC}/v2/state/ledger-end`,
    token
  )) as Record<string, unknown>;
  const offset = (end.offset ?? end.offsetType) as string;
  console.log("Ledger-end offset:", offset);

  // 1) Wildcard — see all contracts
  const wildcardReq: AcsRequest = {
    verbose: true,
    activeAtOffset: offset,
    filter: {
      filtersByParty: {
        [partyId]: {
          cumulative: [
            {
              identifierFilter: {
                WildcardFilter: {
                  value: {
                    includeCreatedEventBlob: false,
                  },
                },
              },
            },
          ],
        },
      },
    },
  };

  const wildcardResp = (await postJson(
    `${LEDGER_JSON_SYNC}/v2/state/active-contracts`,
    token,
    wildcardReq,
    "ACS_WILDCARD"
  )) as unknown[];

  const result: AcsCheckResult = {
    offset,
    wildcardCount: 0,
    templateBreakdown: {},
    holdingContracts: 0,
    instructionContractId: null,
  };

  if (!Array.isArray(wildcardResp)) {
    console.log("Wildcard ACS response is not an array, dumping keys:", Object.keys(wildcardResp));
    return result;
  }

  result.wildcardCount = wildcardResp.length;
  console.log("\nTotal active contracts:", wildcardResp.length);

  for (const entry of wildcardResp) {
    const blob = JSON.stringify(entry);
    const m = blob.match(/"templateId"\s*:\s*"([^"]+)"/);
    if (m) {
      const tid = m[1];
      result.templateBreakdown[tid] = (result.templateBreakdown[tid] ?? 0) + 1;
    }
    if (blob.includes("AmuletTransferInstruction")) {
      const cidM = blob.match(/"contractId"\s*:\s*"([^"]+)"/);
      if (cidM) {
        result.instructionContractId = cidM[1];
      }
    }
  }

  for (const [tid, count] of Object.entries(result.templateBreakdown)) {
    console.log(`  ${count} x ${tid}`);
  }

  if (result.instructionContractId) {
    console.log("  -> AmuletTransferInstruction cid:", result.instructionContractId);
  }

  // 2) Filtered over Holding interface
  const holdingReq: AcsRequest = {
    verbose: true,
    activeAtOffset: offset,
    filter: {
      filtersByParty: {
        [partyId]: {
          cumulative: [
            {
              identifierFilter: {
                InterfaceFilter: {
                  value: {
                    includeInterfaceView: true,
                    includeCreatedEventBlob: false,
                    interfaceId: HOLDING_INTERFACE,
                  },
                },
              },
            },
          ],
        },
      },
    },
  };

  const holdingResp = (await postJson(
    `${LEDGER_JSON_SYNC}/v2/state/active-contracts`,
    token,
    holdingReq,
    "ACS_HOLDING"
  )) as unknown[];

  result.holdingContracts = Array.isArray(holdingResp) ? holdingResp.length : 0;
  console.log("\nHolding-filtered ACS entries:", result.holdingContracts);

  return result;
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("check-acs.ts");
if (isMain) {
  const partyId = process.argv[2] || process.env.PARTY_ID;
  if (!partyId) {
    console.error("Usage: tsx src/check-acs.ts <partyId>");
    console.error("Or set PARTY_ID in .env");
    process.exit(1);
  }
  const tok = (await getToken()).accessToken;
  const result = await checkAcs(tok, partyId);
  console.log("\nACS Result:", JSON.stringify(result, null, 2));
}
