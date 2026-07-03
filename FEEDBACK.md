# Docs Feedback Cantor8 "Touching the Ledger" Lab

Confirmed by running the full TypeScript implementation against DevNet.

## What worked
- Auth via Keycloak client_credentials — follows the sheet's snippet exactly.
- Party allocation: `POST /v0/admin/users { name: "<hint>" }` returns partyId.
- ACS queries: `GET /v2/state/ledger-end` + `POST /v2/state/active-contracts` with wildcard and Holding filters.
- Finding incoming CC as `AmuletTransferInstruction` in wildcard ACS.
- Accepting transfer via `TransferInstruction_Accept` with choice context from scan-proxy.

## Issues found

### 1. Party allocation path not stated
- Sheet says "use validator's Admin API" but gives no exact endpoint path.
- Working: `POST /v0/admin/users { name: "<hint>" }`.

### 2. `userId` must match token's user
- Any `userId` other than `"validator-backend@clients"` returns masked 403.
- Fix: always use `userId: "validator-backend@clients"`.

### 3. TransferPreapproval template resolution
- `#splice-wallet:Splice.Wallet.TransferPreapproval:TransferPreapprovalProposal` may return `TEMPLATES_OR_INTERFACES_NOT_FOUND` (template not vetted on participant).
- CreateArguments (`receiver`, `provider`) also need DSO/admin party refs.

### 4. Coins arrive as AmuletTransferInstruction, not Holding
- After team sends CC, they appear as `Splice.AmuletTransferInstruction:AmuletTransferInstruction`, not as a Holding or wallet TransferOffer.
- Must call `TransferInstruction_Accept` to claim.

### 5. Accept requires registry choice context
- `TransferInstruction_Accept` fails with `Missing context entry for: external-party-config-state` unless context is fetched.
- Working endpoint: `POST {ADMIN_BASE}/v0/scan-proxy/registry/transfer-instruction/v1/{cid}/choice-contexts/accept`
- Returns `choiceContextData` (→ `extraArgs.context`) and `disclosedContracts` (4 contracts).

## Party IDs used during testing
- (insert your allocated party IDs here)
