import { existsSync } from "node:fs";
import {
  listOutcomes,
  listPlaybooks,
  listWaves,
  readBrief,
  readWave,
} from "./board.js";
import { MetaError } from "./errors.js";
import { hashBrief } from "./hash.js";

export interface ValidateIssue {
  level: "error" | "warn";
  code: string;
  message: string;
}

export function validateMeta(
  root: string,
  opts?: { waveId?: string; strict?: boolean },
): ValidateIssue[] {
  const issues: ValidateIssue[] = [];
  const waves = listWaves(root);
  const outcomes = listOutcomes(root);

  const openWaves = waves.filter((w) => w.status === "open");
  if (openWaves.length > 1) {
    issues.push({
      level: opts?.strict ? "error" : "warn",
      code: "MULTI_OPEN_WAVES",
      message: `${openWaves.length} open waves`,
    });
  }

  const targetWaves = opts?.waveId
    ? waves.filter((w) => w.wave_id === opts.waveId)
    : waves;

  if (opts?.waveId && targetWaves.length === 0) {
    issues.push({
      level: "error",
      code: "WAVE_NOT_FOUND",
      message: `wave ${opts.waveId} not found`,
    });
  }

  for (const w of targetWaves) {
    const brief = readBrief(root, w.brief_id);
    if (!brief) {
      issues.push({
        level: "error",
        code: "BRIEF_MISSING",
        message: `wave ${w.wave_id} brief ${w.brief_id} missing`,
      });
    } else {
      const h = hashBrief(brief as unknown as Record<string, unknown>);
      if (h !== w.brief_hash || h !== brief.brief_hash) {
        issues.push({
          level: "error",
          code: "BRIEF_HASH_MISMATCH",
          message: `wave ${w.wave_id} brief hash mismatch`,
        });
      }
    }

    if (
      (w.status === "closed" || w.status === "aborted") &&
      w.planned_claims.length > 0
    ) {
      const hasAny = w.planned_claims.some((c) =>
        outcomes.some((o) => o.claim_id === c && o.wave_id === w.wave_id),
      );
      if (!hasAny && w.status === "closed") {
        issues.push({
          level: opts?.strict ? "error" : "warn",
          code: "WAVE_EMPTY_CLOSE",
          message: `wave ${w.wave_id} closed with no outcomes for planned claims`,
        });
      }
    }
  }

  for (const o of outcomes) {
    if (opts?.waveId && o.wave_id !== opts.waveId) continue;
    const w = readWave(root, o.wave_id);
    if (!w) {
      issues.push({
        level: "error",
        code: "WAVE_ORPHAN_OUTCOME",
        message: `outcome ${o.claim_id} references missing wave ${o.wave_id}`,
      });
    }
  }

  for (const pb of listPlaybooks(root)) {
    if (pb.status === "active" && !pb.source_proposal_id) {
      issues.push({
        level: "warn",
        code: "PLAYBOOK_NO_PROPOSAL",
        message: `playbook ${pb.playbook_id} has no source_proposal_id`,
      });
    }
  }

  // ensure board exists
  if (!existsSync(root)) {
    issues.push({
      level: "error",
      code: "NOT_INITIALIZED",
      message: "root missing",
    });
  }

  return issues;
}

export function assertValidate(
  root: string,
  opts?: { waveId?: string; strict?: boolean },
): ValidateIssue[] {
  const issues = validateMeta(root, opts);
  const errors = issues.filter((i) => i.level === "error");
  if (errors.length > 0) {
    throw new MetaError(
      "VALIDATE_FAILED",
      errors.map((e) => `${e.code}: ${e.message}`).join("; "),
      issues,
    );
  }
  return issues;
}
