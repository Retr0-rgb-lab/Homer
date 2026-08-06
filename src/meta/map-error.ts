import type { FailureClass } from "./types.js";

export function mapErrorCodeToFailureClass(
  code: string | undefined,
): FailureClass | undefined {
  if (!code) return undefined;
  switch (code) {
    case "PATH_NOT_ALLOWED":
    case "FORBIDDEN_TOUCHED":
      return "path";
    case "ACCEPTANCE_MISSING":
    case "ACCEPTANCE_FAILED":
    case "ACCEPTANCE_DUP":
      return "acceptance";
    case "OPEN_QUESTIONS":
      return "open_questions";
    case "CLAIM_CONFLICT":
    case "SINGLE_OWNER_CONFLICT":
      return "lease";
    case "BUDGET_EXCEEDED":
      return "budget";
    case "SCHEMA_INVALID":
    case "EVIDENCE_MISSING":
    case "VERSION_MISMATCH":
      return "schema";
    default:
      return "other";
  }
}

export function pathPrefix(path: string, depth: number): string {
  const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
  return parts.slice(0, Math.max(1, depth)).join("/");
}
