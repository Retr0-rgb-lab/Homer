export type MetaErrorCode =
  | "NOT_INITIALIZED"
  | "HOMER_NOT_FOUND"
  | "HOMER_UNFROZEN"
  | "HOMER_CLAIM_MISSING"
  | "WAVE_NOT_FOUND"
  | "WAVE_NOT_OPEN"
  | "WAVE_EXISTS"
  | "BRIEF_MISSING"
  | "BRIEF_HASH_MISMATCH"
  | "PROPOSAL_NOT_FOUND"
  | "PROPOSAL_NOT_OPEN"
  | "PLAYBOOK_NOT_FOUND"
  | "SCHEMA_INVALID"
  | "ROOT_MISMATCH"
  | "VALIDATE_FAILED"
  | "USAGE"
  | "HOMER_CLI_JSON_INVALID"
  | "WAVE_ORPHAN_OUTCOME"
  | "GENERIC";

const EXIT: Record<MetaErrorCode, number> = {
  NOT_INITIALIZED: 3,
  HOMER_NOT_FOUND: 3,
  HOMER_UNFROZEN: 4,
  HOMER_CLAIM_MISSING: 1,
  WAVE_NOT_FOUND: 1,
  WAVE_NOT_OPEN: 4,
  WAVE_EXISTS: 4,
  BRIEF_MISSING: 1,
  BRIEF_HASH_MISMATCH: 1,
  PROPOSAL_NOT_FOUND: 1,
  PROPOSAL_NOT_OPEN: 4,
  PLAYBOOK_NOT_FOUND: 1,
  SCHEMA_INVALID: 1,
  ROOT_MISMATCH: 3,
  VALIDATE_FAILED: 1,
  USAGE: 2,
  HOMER_CLI_JSON_INVALID: 2,
  WAVE_ORPHAN_OUTCOME: 1,
  GENERIC: 1,
};

export class MetaError extends Error {
  readonly code: MetaErrorCode;
  readonly exitCode: number;
  readonly details?: unknown;

  constructor(code: MetaErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "MetaError";
    this.code = code;
    this.exitCode = EXIT[code] ?? 1;
    this.details = details;
  }
}
