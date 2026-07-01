export interface AuthToken {
  accessToken: string;
  expiresIn: number;
}

export interface SynchronizerInfo {
  synchronizerId: string;
}

export interface ConnectedSynchronizers {
  connectedSynchronizers: SynchronizerInfo[];
}

export interface LedgerEnd {
  offset: string;
}

export interface IdentifierFilterValue {
  includeCreatedEventBlob?: boolean;
  includeInterfaceView?: boolean;
  interfaceId?: string;
}

export interface IdentifierFilter {
  InterfaceFilter?: { value: IdentifierFilterValue };
  WildcardFilter?: { value: IdentifierFilterValue };
}

export interface AcsFilter {
  filtersByParty: Record<string, { cumulative: { identifierFilter: IdentifierFilter }[] }>;
}

export interface AcsRequest {
  verbose: boolean;
  activeAtOffset: string;
  filter: AcsFilter;
}

export interface CreateCommand {
  templateId: string;
  createArguments: Record<string, unknown>;
}

export interface ExerciseCommand {
  templateId: string;
  contractId: string;
  choice: string;
  choiceArgument: Record<string, unknown>;
}

export type Command = { CreateCommand: CreateCommand } | { ExerciseCommand: ExerciseCommand };

export interface SubmitAndWaitRequest {
  commands: Command[];
  commandId: string;
  userId: string;
  actAs: string[];
  readAs: string[];
  synchronizerId?: string;
  disclosedContracts?: DisclosedContract[];
}

export interface DisclosedContract {
  templateId: string;
  contractId: string;
  createdEventBlob: string;
  synchronizerId: string;
}

export interface PrepareRequest {
  userId: string;
  commandId: string;
  actAs: string[];
  readAs: string[];
  synchronizerId: string;
  verboseHashing: boolean;
  packageIdSelectionPreference: string[];
  commands: Command[];
}

export interface PartySignature {
  party: string;
  signatures: {
    format: string;
    signature: string;
    signedBy: string;
    signingAlgorithmSpec: string;
  }[];
}

export interface ExecuteRequest {
  preparedTransaction: unknown;
  hashingSchemeVersion: string;
  userId: string;
  submissionId: string;
  deduplicationPeriod: { Empty: Record<string, never> };
  partySignatures: { signatures: PartySignature[] };
}

export interface ChoiceContextResponse {
  choiceContextData?: Record<string, unknown>;
  disclosedContracts?: DisclosedContract[];
}
