import "dotenv/config";

export const IDP_BASE_URL = "https://auth.dev.digik.cantor8.tech";
export const REALM = "master";

export const CLIENT_ID = process.env.CLIENT_ID ?? "hackathon";
export const CLIENT_SECRET = process.env.CLIENT_SECRET ?? "0JElLeAZK7fcRF4ngghM2s7XWxPgDYSD";

export const ADMIN_BASE = "https://api.validator.dev.digik.cantor8.tech/api/validator";
export const LEDGER_JSON_SYNC = "https://api.validator.dev.digik.cantor8.tech/api/ledger";

export const PARTY_ID = process.env.PARTY_ID ?? "";

export const USER_ID = "validator-backend@clients";

export const PREAPPROVAL_PROPOSAL = "#splice-wallet:Splice.Wallet.TransferPreapproval:TransferPreapprovalProposal";
export const HOLDING_INTERFACE = "#splice-api-token-holding-v1:Splice.Api.Token.HoldingV1:Holding";
export const TRANSFER_INSTRUCTION_INTERFACE = "#splice-api-token-transfer-instruction-v1:Splice.Api.Token.TransferInstructionV1:TransferInstruction";
