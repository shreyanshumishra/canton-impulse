/**
 * Step 5b: Compose and submit a Token Standard transfer to another party.
 *
 * This is the most exploratory step. The Token Standard transfer flow typically:
 *   1. Use the Splice Transfer Instruction API to create a transfer instruction
 *      POST .../registry/transfer-instruction/v1/transfer-factory
 *   2. Or create it directly via a Ledger API CreateCommand if the template is vetted
 *
 * Reference:
 *   https://docs.canton.network/reference/splice-transfer-instruction-api/post-registrytransfer-instructionv1transfer-factory
 *   https://docs.canton.network/reference/splice-token-metadata-service/get-registrymetadatav1info
 */
import { getToken } from "./auth.js";
import { postJsonRaw } from "./client.js";
import { ADMIN_BASE, LEDGER_JSON_SYNC, TRANSFER_INSTRUCTION_INTERFACE, USER_ID } from "./config.js";
import type { Command, SubmitAndWaitRequest } from "./types.js";

export interface TransferResult {
  attempted: boolean;
  success: boolean;
  method: "ledger-api" | "registry-api" | "none";
  contractId?: string;
  error?: string;
}

export async function makeTransfer(
  token: string,
  senderPartyId: string,
  receiverPartyId: string,
  amount: string = "1.0",
  instrument: string = "CC"
): Promise<TransferResult> {
  const result: TransferResult = { attempted: true, success: false, method: "none" };

  // --- Option A: Ledger API CreateCommand for transfer instruction ---
  try {
    const commandId = `transfer-${crypto.randomUUID()}`;

    const commands: Command[] = [
      {
        CreateCommand: {
          templateId: TRANSFER_INSTRUCTION_INTERFACE,
          createArguments: {
            sender: senderPartyId,
            receiver: receiverPartyId,
            amount,
            instrument,
          },
        },
      },
    ];

    const payload: SubmitAndWaitRequest = {
      commands,
      commandId,
      userId: USER_ID,
      actAs: [senderPartyId],
      readAs: [senderPartyId, receiverPartyId],
    };

    const resp = await postJsonRaw(
      `${LEDGER_JSON_SYNC}/v2/commands/submit-and-wait`,
      token,
      payload,
      "TRANSFER_LEDGER_API"
    );

    if (resp.ok) {
      const body = (await resp.json()) as Record<string, unknown>;
      result.success = true;
      result.method = "ledger-api";
      result.contractId = (body.contractId ?? body.contract_id) as string;
      console.log("Transfer instruction created via Ledger API:", result.contractId);
      return result;
    }

    const errText = await resp.text();
    result.error = errText.slice(0, 400);
    console.log("Ledger API transfer failed, trying registry API...");
  } catch (e) {
    result.error = String(e);
    console.log("Ledger API transfer error, trying registry API...");
  }

  // --- Option B: Registry Transfer Instruction API ---
  try {
    const url = `${ADMIN_BASE}/v0/scan-proxy/registry/transfer-instruction/v1/transfer-factory`;
    const payload = {
      sender: senderPartyId,
      receiver: receiverPartyId,
      amount,
      instrument,
    };

    const resp = await postJsonRaw(url, token, payload, "TRANSFER_REGISTRY");

    if (resp.ok) {
      const body = (await resp.json()) as Record<string, unknown>;
      result.success = true;
      result.method = "registry-api";
      result.contractId = (body.contractId ?? body.contract_id ?? body.instructionId) as string;
      console.log("Transfer instruction created via Registry API:", result.contractId);
      return result;
    }

    const errText = await resp.text();
    result.error = errText.slice(0, 400);
    console.log("Registry API transfer result:", resp.status, errText.slice(0, 200));
  } catch (e) {
    result.error = String(e);
    console.log("Registry API transfer error:", String(e));
  }

  console.log("\nOutbound transfer could not be completed. This may require:");
  console.log("  - A vetting TransferPreapproval template on the participant");
  console.log("  - The correct registry transfer-factory endpoint");
  console.log("  - The receiver to have a preapproval set up");

  return result;
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("make-transfer.ts");
if (isMain) {
  const sender = process.argv[2] || process.env.PARTY_ID;
  const receiver = process.argv[3];
  if (!sender || !receiver) {
    console.error("Usage: tsx src/make-transfer.ts <senderPartyId> <receiverPartyId> [amount]");
    process.exit(1);
  }
  const amount = process.argv[4] ?? "1.0";
  const tok = (await getToken()).accessToken;
  const result = await makeTransfer(tok, sender, receiver, amount);
  console.log("\nTransfer result:", JSON.stringify(result, null, 2));
}
