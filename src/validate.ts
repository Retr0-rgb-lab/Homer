import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  claimsDir,
  evidenceDir,
  packetsDir,
  readCurrent,
  readL1,
} from "./board.js";
import { validateClaim, validateColdStart, validateReturn } from "./schema.js";
import type { ColdStart, ReturnPacket } from "./types.js";

export function validateAll(
  root: string,
): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = [];

  const current = readCurrent(root);
  if (!current) {
    errors.push("UNFROZEN: missing contracts/current.json");
    return { ok: false, errors };
  }

  try {
    readL1(root, current.version);
  } catch (e) {
    errors.push(
      `L1 for ${current.version}: ${e instanceof Error ? e.message : String(e)}`,
    );
  }

  // Claims
  const cDir = claimsDir(root);
  if (existsSync(cDir)) {
    for (const name of readdirSync(cDir)) {
      if (!name.endsWith(".json")) continue;
      const path = join(cDir, name);
      try {
        const raw = JSON.parse(readFileSync(path, "utf8"));
        // Strip release_reason for schema (optional field beyond v1 schema file)
        const forSchema = { ...raw };
        delete forSchema.release_reason;
        validateClaim(forSchema);
      } catch (e) {
        errors.push(
          `claim ${name}: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }

  // Evidence return packets
  const eDir = evidenceDir(root);
  if (existsSync(eDir)) {
    for (const claimId of readdirSync(eDir)) {
      const retPath = join(eDir, claimId, "return.json");
      if (!existsSync(retPath)) continue;
      try {
        const raw = JSON.parse(readFileSync(retPath, "utf8")) as ReturnPacket;
        validateReturn(raw);
        if (raw.contract_version !== current.version) {
          errors.push(
            `evidence/${claimId}: contract_version ${raw.contract_version} !== current ${current.version} (warn)`,
          );
        }
      } catch (e) {
        errors.push(
          `evidence/${claimId}/return.json: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }

  // Cold-start packets
  const pDir = packetsDir(root);
  if (existsSync(pDir)) {
    for (const claimId of readdirSync(pDir)) {
      const csPath = join(pDir, claimId, "cold-start.json");
      if (!existsSync(csPath)) continue;
      try {
        const raw = JSON.parse(readFileSync(csPath, "utf8")) as ColdStart;
        // Non-empty transcript → fail (spec 04 §1)
        if (
          typeof raw.transcript === "string" &&
          raw.transcript.length > 0
        ) {
          errors.push(
            `packets/${claimId}/cold-start.json: non-empty transcript is forbidden`,
          );
          continue;
        }
        validateColdStart(raw);
        if (raw.contract_version !== current.version) {
          errors.push(
            `packets/${claimId}: contract_version ${raw.contract_version} !== current ${current.version} (warn)`,
          );
        }
      } catch (e) {
        errors.push(
          `packets/${claimId}/cold-start.json: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true };
}
