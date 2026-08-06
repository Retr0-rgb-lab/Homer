export type ClaimStatus = "active" | "completed" | "failed" | "released";

export interface CurrentPointer {
  version: string;
  frozen_at: string;
  approved_by: string;
}

export interface L1Acceptance {
  id: string;
  command: string;
  expect?: { exit_code?: number };
}

export interface L1Interface {
  name: string;
  signature?: string;
  path?: string;
  note?: string;
}

export interface L1 {
  schema_version: 1;
  version: string;
  title: string;
  interfaces: L1Interface[];
  acceptance: L1Acceptance[];
  allowed_paths: string[];
  forbidden_paths: string[];
  single_owner_paths: string[];
  budget?: { max_claims?: number };
  stop_conditions?: string[];
  notes?: string;
}

export interface Claim {
  schema_version: 1;
  id: string;
  contract_version: string;
  allowed_paths: string[];
  forbidden_paths: string[];
  status: ClaimStatus;
  owner: string;
  created_at: string;
  updated_at: string;
  note?: string;
  release_reason?: string;
}

export interface ReturnPacket {
  schema_version: 1;
  claim_id: string;
  contract_version: string;
  files_touched: string[];
  patch_ref?: string;
  evidence: {
    commands: Array<{
      id: string;
      command: string;
      exit_code: number;
      logged_at: string;
      stdout?: string;
      stderr?: string;
      duration_ms?: number;
    }>;
  };
  decisions: string[];
  open_questions: string[];
}

export interface ColdStart {
  schema_version: 1;
  claim_id: string;
  contract_version: string;
  l0_summary: string;
  l1_slice: {
    interfaces?: unknown[];
    acceptance_ids: string[];
  };
  allowed_paths: string[];
  forbidden_paths: string[];
  budget?: object;
  stop_conditions?: string[];
  pointers?: {
    files?: string[];
    symbols?: string[];
  };
  transcript?: string;
}

export interface ContractMeta {
  schema_version: 1;
  version: string;
  frozen_at: string;
  approved_by: string;
  tool_version: string;
}

export interface HomerConfig {
  schema_version: 1;
  hosts: string[];
  default_host?: string;
  path_match: "glob";
}
