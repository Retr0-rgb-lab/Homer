import { existsSync, readFileSync } from "node:fs";
import {
  evidenceReturnPath,
  readClaim,
  readCurrent,
  readL1,
  writeClaim,
} from "./board.js";
import { HomerError } from "./errors.js";
import { matchPattern, normalizeRepoPath } from "./paths.js";
import { validateReturn } from "./schema.js";
import type { Claim, L1, ReturnPacket } from "./types.js";

export function gateClaim(opts: {
  root: string;
  claimId: string;
  allowOpenQuestions?: boolean;
}): Promise<{ claim: Claim }> {
  return gateClaimAsync(opts);
}

async function gateClaimAsync(opts: {
  root: string;
  claimId: string;
  allowOpenQuestions?: boolean;
}): Promise<{ claim: Claim }> {
  const { root, claimId } = opts;
  const allowOpenQuestions = opts.allowOpenQuestions ?? false;

  const current = readCurrent(root);
  if (!current) {
    throw new HomerError(
      "UNFROZEN",
      "no frozen contract (missing contracts/current.json)",
    );
  }

  const claim = readClaim(root, claimId);
  if (claim.status !== "active") {
    throw new HomerError(
      "CLAIM_NOT_ACTIVE",
      `claim ${claimId} is not active (status=${claim.status})`,
      { status: claim.status },
    );
  }

  // Contract versions must align: return = claim = current
  if (claim.contract_version !== current.version) {
    throw new HomerError(
      "CLAIM_NOT_ACTIVE",
      `claim contract_version ${claim.contract_version} !== current ${current.version}`,
      {
        claim_version: claim.contract_version,
        current_version: current.version,
      },
    );
  }

  const retPath = evidenceReturnPath(root, claimId);
  if (!existsSync(retPath)) {
    throw new HomerError(
      "EVIDENCE_MISSING",
      `missing return.json for claim ${claimId}`,
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(retPath, "utf8"));
  } catch (e) {
    throw new HomerError(
      "EVIDENCE_MISSING",
      `return.json is not valid JSON for claim ${claimId}`,
      e,
    );
  }

  let ret: ReturnPacket;
  try {
    ret = validateReturn(raw);
  } catch (e) {
    if (e instanceof HomerError) throw e;
    throw new HomerError(
      "SCHEMA_INVALID",
      `return.json failed schema for claim ${claimId}`,
      e,
    );
  }

  if (ret.claim_id !== claimId) {
    throw new HomerError(
      "SCHEMA_INVALID",
      `return.claim_id ${ret.claim_id} !== ${claimId}`,
    );
  }

  if (
    ret.contract_version !== current.version ||
    ret.contract_version !== claim.contract_version ||
    claim.contract_version !== current.version
  ) {
    throw new HomerError(
      "VERSION_MISMATCH",
      `contract_version mismatch: return=${ret.contract_version} claim=${claim.contract_version} current=${current.version}`,
      {
        return_version: ret.contract_version,
        claim_version: claim.contract_version,
        current_version: current.version,
      },
    );
  }

  const l1 = readL1(root, current.version);

  // Path checks on files_touched
  checkFilesTouched(ret.files_touched, claim, l1);

  // Acceptance evidence 1:1
  checkAcceptance(l1, ret);

  // open_questions
  if (
    !allowOpenQuestions &&
    Array.isArray(ret.open_questions) &&
    ret.open_questions.length > 0
  ) {
    throw new HomerError(
      "OPEN_QUESTIONS",
      `open_questions present (${ret.open_questions.length}); use --allow-open-questions to pass`,
      { open_questions: ret.open_questions },
    );
  }

  // Success → completed
  const updated: Claim = {
    ...claim,
    status: "completed",
    updated_at: new Date().toISOString(),
  };
  await writeClaim(root, updated);
  return { claim: updated };
}

function checkFilesTouched(
  files: string[],
  claim: Claim,
  l1: L1,
): void {
  const forbidden = unique([
    ...claim.forbidden_paths,
    ...l1.forbidden_paths,
  ]);

  for (const raw of files) {
    const fp = normalizeRepoPath(raw);

    const allowed = claim.allowed_paths.some((p) => matchPattern(p, fp));
    if (!allowed) {
      throw new HomerError(
        "PATH_NOT_ALLOWED",
        `files_touched path not covered by claim.allowed: ${fp}`,
        { path: fp, allowed: claim.allowed_paths },
      );
    }

    for (const F of forbidden) {
      if (matchPattern(F, fp)) {
        throw new HomerError(
          "FORBIDDEN_TOUCHED",
          `files_touched path is forbidden: ${fp} (matched ${F})`,
          { path: fp, forbidden: F },
        );
      }
    }
  }
}

function checkAcceptance(l1: L1, ret: ReturnPacket): void {
  const commands = ret.evidence.commands;
  const cmdIds = commands.map((c) => c.id);

  // Dup in acceptance
  const accIds = l1.acceptance.map((a) => a.id);
  const accSeen = new Set<string>();
  for (const id of accIds) {
    if (accSeen.has(id)) {
      throw new HomerError(
        "ACCEPTANCE_DUP",
        `duplicate acceptance id in L1: ${id}`,
      );
    }
    accSeen.add(id);
  }

  // Dup in evidence
  const cmdSeen = new Set<string>();
  for (const id of cmdIds) {
    if (cmdSeen.has(id)) {
      throw new HomerError(
        "ACCEPTANCE_DUP",
        `duplicate evidence command id: ${id}`,
      );
    }
    cmdSeen.add(id);
  }

  // Exactly once per acceptance id
  for (const acc of l1.acceptance) {
    const matches = commands.filter((c) => c.id === acc.id);
    if (matches.length === 0) {
      throw new HomerError(
        "ACCEPTANCE_MISSING",
        `missing evidence command for acceptance id: ${acc.id}`,
        { id: acc.id },
      );
    }
    if (matches.length > 1) {
      throw new HomerError(
        "ACCEPTANCE_DUP",
        `multiple evidence commands for acceptance id: ${acc.id}`,
      );
    }
    const expected = acc.expect?.exit_code ?? 0;
    const actual = matches[0]!.exit_code;
    if (actual !== expected) {
      throw new HomerError(
        "ACCEPTANCE_FAILED",
        `acceptance ${acc.id}: exit_code ${actual} !== expected ${expected}`,
        { id: acc.id, expected, actual },
      );
    }
  }

  // Extra evidence ids not in acceptance — treat as missing alignment
  for (const c of commands) {
    if (!accSeen.has(c.id)) {
      throw new HomerError(
        "ACCEPTANCE_MISSING",
        `evidence command id not in L1.acceptance: ${c.id}`,
        { id: c.id },
      );
    }
  }
}

function unique(paths: string[]): string[] {
  return [...new Set(paths.map(normalizeRepoPath))];
}
