/**
 * Canton Low-Level Lab — run the full flow step by step.
 *
 * Usage:
 *   tsx src/flow.ts                         # allocate + run (no initial party)
 *   tsx src/flow.ts <existingPartyId>       # skip allocation, use existing party
 *
 * The flow:
 *   0. Auth
 *   1. Allocate internal party (if no party ID provided)
 *   2. Attempt PreApproval setup (may fail — template may not be vetted)
 *   3. Check ACS (wildcard + Holding filter — expect 0 balance initially)
 *      -> report party ID to team to receive CC
 *   4. Accept incoming AmuletTransferInstruction (when CC arrive)
 *   5. Re-check ACS for Holding contracts (balance after accept)
 *   6. Attempt outbound transfer (exploratory)
 */
import "dotenv/config";
import { getToken } from "./auth.js";
import { allocateParty } from "./allocate-party.js";
import { setupPreapproval } from "./setup-preapproval.js";
import { checkAcs } from "./check-acs.js";
import { acceptTransfer } from "./accept-transfer.js";
import { makeTransfer } from "./make-transfer.js";
import { PARTY_ID } from "./config.js";
import type { AuthToken } from "./types.js";

interface FlowState {
  token: AuthToken;
  partyId: string;
  instructionCid: string | null;
}

async function step0Auth(): Promise<AuthToken> {
  console.log("\n=== Step 0: Auth ===");
  const tok = await getToken();
  console.log("Token expires in:", tok.expiresIn, "seconds");
  return tok;
}

async function step1Allocate(token: string, hint: string): Promise<string> {
  console.log("\n=== Step 1: Allocate Internal Party ===");
  const result = await allocateParty(token, hint);
  if (!result.partyId) {
    throw new Error("Party allocation returned no partyId");
  }
  console.log("Party ID:", result.partyId);
  console.log("Add this to your .env as PARTY_ID=<id> for future runs");
  return result.partyId;
}

async function step2Preapproval(token: string, partyId: string): Promise<void> {
  console.log("\n=== Step 2: Setup TransferPreapproval ===");
  const result = await setupPreapproval(token, partyId);
  if (result.success) {
    console.log("Preapproval created successfully:", result.contractId);
  } else {
    console.log("Preapproval step skipped/blocked:", result.error?.slice(0, 200));
    console.log("This is expected if the template isn't vetted on DevNet.");
  }
}

async function step3CheckAcs(token: string, partyId: string): Promise<FlowState> {
  console.log("\n=== Step 3/4: Check ACS ===");
  const acs = await checkAcs(token, partyId);
  console.log(
    `Balance (Holding contracts): ${acs.holdingContracts}, Total contracts: ${acs.wildcardCount}`
  );

  if (acs.holdingContracts === 0) {
    console.log("\nNo balance yet. Share your Party ID with the team to receive CC:");
    console.log(partyId);
    console.log("Once sent, the coins arrive as an AmuletTransferInstruction.");
    console.log("Re-run with the same party ID to accept them.");
  }

  return { token: { accessToken: token, expiresIn: 0 }, partyId, instructionCid: acs.instructionContractId };
}

async function step4Accept(
  token: string,
  partyId: string,
  instructionCid: string | null
): Promise<void> {
  console.log("\n=== Step 4: Accept Incoming Transfer ===");
  const result = await acceptTransfer(token, partyId, instructionCid ?? undefined);
  if (result.accepted) {
    console.log("Transfer accepted! Holdings after accept:", result.holdingAfterAccept);
  } else {
    console.log("No transfer to accept yet, or accept failed.");
    if (result.contractId) {
      console.log("Found instruction but accept failed. Check error above.");
    }
  }
}

async function step5Transfer(token: string, partyId: string): Promise<void> {
  console.log("\n=== Step 5: Outbound Token Standard Transfer ===");
  const recipient = process.env.RECIPIENT_PARTY_ID;
  if (!recipient) {
    console.log("No RECIPIENT_PARTY_ID set in .env — skipping outbound transfer.");
    console.log("To try, add RECIPIENT_PARTY_ID=<targetPartyId> to .env");
    return;
  }
  const result = await makeTransfer(token, partyId, recipient);
  if (result.success) {
    console.log("Transfer created:", result.contractId);
  } else {
    console.log("Transfer attempt failed or is blocked:", result.error?.slice(0, 200));
  }
}

async function main(): Promise<void> {
  const providedPartyId = process.argv[2] || PARTY_ID;
  let state: FlowState;

  // Step 0
  const tok = await step0Auth();

  // Step 1 (conditional)
  if (providedPartyId) {
    console.log("\n=== Step 1: Skipped (using existing party) ===");
    console.log("Party ID:", providedPartyId);
    state = { token: tok, partyId: providedPartyId, instructionCid: null };
  } else {
    const partyId = await step1Allocate(tok.accessToken, "hackathon-party-" + Date.now().toString(36));
    state = { token: tok, partyId, instructionCid: null };
  }

  // Step 2
  await step2Preapproval(tok.accessToken, state.partyId);

  // Step 3
  state = await step3CheckAcs(tok.accessToken, state.partyId);

  // Step 4 (accept if we find an instruction or if forced)
  const forceAccept = process.env.FORCE_ACCEPT === "true";
  if (forceAccept || state.instructionCid) {
    await step4Accept(tok.accessToken, state.partyId, state.instructionCid);
  } else {
    console.log("\n=== Step 4: Skipped (no instruction found, set FORCE_ACCEPT=true to retry) ===");
  }

  // Step 5 (outbound)
  await step5Transfer(tok.accessToken, state.partyId);

  console.log("\n=== Flow complete ===");
  console.log("Party ID:", state.partyId);
}

main().catch((err) => {
  console.error("\nFlow failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
