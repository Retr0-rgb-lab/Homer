export type ErrorCode =
  | "UNFROZEN"
  | "L0_INVALID"
  | "L1_INVALID"
  | "CLAIM_CONFLICT"
  | "SINGLE_OWNER_CONFLICT"
  | "BUDGET_EXCEEDED"
  | "CLAIM_EXISTS"
  | "CLAIM_NOT_ACTIVE"
  | "CLAIM_NOT_FOUND"
  | "PATH_NOT_ALLOWED"
  | "FORBIDDEN_TOUCHED"
  | "EVIDENCE_MISSING"
  | "ACCEPTANCE_MISSING"
  | "ACCEPTANCE_FAILED"
  | "ACCEPTANCE_DUP"
  | "OPEN_QUESTIONS"
  | "SCHEMA_INVALID"
  | "VERSION_MISMATCH"
  | "NOT_INITIALIZED";

const EXIT: Record<ErrorCode, number> = {
  UNFROZEN: 4,
  L0_INVALID: 1,
  L1_INVALID: 1,
  CLAIM_CONFLICT: 4,
  SINGLE_OWNER_CONFLICT: 4,
  BUDGET_EXCEEDED: 4,
  CLAIM_EXISTS: 4,
  CLAIM_NOT_ACTIVE: 1,
  CLAIM_NOT_FOUND: 1,
  PATH_NOT_ALLOWED: 1,
  FORBIDDEN_TOUCHED: 1,
  EVIDENCE_MISSING: 1,
  ACCEPTANCE_MISSING: 1,
  ACCEPTANCE_FAILED: 1,
  ACCEPTANCE_DUP: 1,
  OPEN_QUESTIONS: 1,
  SCHEMA_INVALID: 1,
  VERSION_MISMATCH: 1,
  NOT_INITIALIZED: 3,
};

export class HomerError extends Error {
  readonly code: ErrorCode;
  readonly exitCode: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "HomerError";
    this.code = code;
    this.exitCode = EXIT[code];
    this.details = details;
  }
}
