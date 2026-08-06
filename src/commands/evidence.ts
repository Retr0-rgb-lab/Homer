import { existsSync } from "node:fs";
import {
  evidenceReturnPath,
  readClaim,
  readCurrent,
  readL1,
} from "../board.js";
import { HomerError } from "../errors.js";
import { atomicWriteJson } from "../fsutil.js";
import type { Claim, L1, ReturnPacket } from "../types.js";
import type { GlobalOpts } from "./context.js";
import { emitOk, requireRepoRoot } from "./context.js";
import { UsageError } from "./claim.js";

/**
 * Build a schema-valid return.json skeleton for a claim.
 * Default exit_code is 1 so agents must replace with real measured codes.
 */
export function buildEvidenceSkeleton(
  claim: Claim,
  l1: L1,
  now = new Date(),
): ReturnPacket {
  const logged_at = now.toISOString();
  return {
    schema_version: 1,
    claim_id: claim.id,
    contract_version: claim.contract_version,
    files_touched: [],
    evidence: {
      commands: l1.acceptance.map((acc) => ({
        id: acc.id,
        command: acc.command,
        exit_code: 1,
        logged_at,
      })),
    },
    decisions: [],
    open_questions: [],
  };
}

export async function cmdEvidenceInit(
  g: GlobalOpts,
  opts: { claim?: string; force?: boolean },
): Promise<void> {
  if (!opts.claim) {
    throw new UsageError("evidence init requires --claim <id>");
  }
  const claimId = opts.claim;
  const force = opts.force === true;
  const root = requireRepoRoot(g);

  const current = readCurrent(root);
  if (!current) {
    throw new HomerError(
      "UNFROZEN",
      "no frozen contract (missing contracts/current.json)",
    );
  }

  let claim: Claim;
  try {
    claim = readClaim(root, claimId);
  } catch (e) {
    if (e instanceof HomerError) throw e;
    throw new HomerError(
      "CLAIM_NOT_FOUND",
      `claim not found: ${claimId}`,
      e,
    );
  }

  if (claim.status !== "active") {
    throw new HomerError(
      "CLAIM_NOT_ACTIVE",
      `claim ${claimId} is not active (status=${claim.status})`,
      { status: claim.status },
    );
  }

  if (claim.contract_version !== current.version) {
    throw new HomerError(
      "VERSION_MISMATCH",
      `claim contract_version ${claim.contract_version} !== current ${current.version}`,
      {
        claim_version: claim.contract_version,
        current_version: current.version,
      },
    );
  }

  const outPath = evidenceReturnPath(root, claimId);
  if (existsSync(outPath) && !force) {
    throw new HomerError(
      "SCHEMA_INVALID",
      `return.json already exists for claim ${claimId}; pass --force to overwrite`,
      { path: outPath },
    );
  }

  const l1 = readL1(root, current.version);
  const skeleton = buildEvidenceSkeleton(claim, l1);
  await atomicWriteJson(outPath, skeleton);

  emitOk(
    g,
    `OK evidence init claim=${claimId} path=${outPath} (exit_code placeholders=1; replace after real runs)`,
    {
      claim_id: claimId,
      path: outPath,
      acceptance_ids: l1.acceptance.map((a) => a.id),
      note: "default exit_code is 1; set honest measured codes before gate",
    },
  );
}
