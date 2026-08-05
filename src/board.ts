import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HomerError } from "./errors.js";
import { atomicWriteJson } from "./fsutil.js";
import type { Claim, CurrentPointer, L1 } from "./types.js";
import { validateCurrent, validateL1 } from "./schema.js";

export function homerDir(root: string): string {
  return join(root, ".homer");
}

export function contractsDir(root: string): string {
  return join(homerDir(root), "contracts");
}

export function draftDir(root: string): string {
  return join(contractsDir(root), "_draft");
}

export function claimsDir(root: string): string {
  return join(homerDir(root), "claims");
}

export function evidenceDir(root: string): string {
  return join(homerDir(root), "evidence");
}

export function packetsDir(root: string): string {
  return join(homerDir(root), "packets");
}

export function currentPath(root: string): string {
  return join(contractsDir(root), "current.json");
}

export function claimPath(root: string, id: string): string {
  return join(claimsDir(root), `${id}.json`);
}

export function contractVersionDir(root: string, version: string): string {
  return join(contractsDir(root), version);
}

export function evidenceReturnPath(root: string, claimId: string): string {
  return join(evidenceDir(root), claimId, "return.json");
}

export function coldStartPath(root: string, claimId: string): string {
  return join(packetsDir(root), claimId, "cold-start.json");
}

/**
 * Read contracts/current.json. Returns null if missing (unfrozen).
 */
export function readCurrent(root: string): CurrentPointer | null {
  const path = currentPath(root);
  if (!existsSync(path)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
  try {
    return validateCurrent(raw);
  } catch {
    return null;
  }
}

/**
 * List claims that are status=active AND contract_version === current.version.
 */
export function listActiveClaims(root: string): Claim[] {
  const current = readCurrent(root);
  if (!current) return [];

  const dir = claimsDir(root);
  if (!existsSync(dir)) return [];

  const out: Claim[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    try {
      const claim = readClaimFile(join(dir, name));
      if (
        claim.status === "active" &&
        claim.contract_version === current.version
      ) {
        out.push(claim);
      }
    } catch {
      /* skip corrupt */
    }
  }
  return out;
}

/**
 * List all claim files under claims/ (any status).
 */
export function listAllClaims(root: string): Claim[] {
  const dir = claimsDir(root);
  if (!existsSync(dir)) return [];

  const out: Claim[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    try {
      out.push(readClaimFile(join(dir, name)));
    } catch {
      /* skip corrupt */
    }
  }
  return out;
}

export function readClaim(root: string, id: string): Claim {
  const path = claimPath(root, id);
  if (!existsSync(path)) {
    throw new HomerError("CLAIM_NOT_FOUND", `claim not found: ${id}`);
  }
  return readClaimFile(path);
}

function readClaimFile(path: string): Claim {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new HomerError(
      "SCHEMA_INVALID",
      `invalid claim JSON: ${path}`,
      e,
    );
  }
  // Soft parse: require core fields; release_reason may exist beyond schema.
  const c = raw as Claim;
  if (
    !c ||
    typeof c !== "object" ||
    typeof c.id !== "string" ||
    typeof c.status !== "string" ||
    typeof c.contract_version !== "string"
  ) {
    throw new HomerError("SCHEMA_INVALID", `invalid claim shape: ${path}`);
  }
  return c;
}

export async function writeClaim(root: string, claim: Claim): Promise<void> {
  // Persist as-is (includes optional note / release_reason). Schema is
  // enforced at create time for required fields; supersede may add fields.
  await atomicWriteJson(claimPath(root, claim.id), claim);
}

export function readL1(root: string, version: string): L1 {
  const path = join(contractVersionDir(root, version), "L1.json");
  if (!existsSync(path)) {
    throw new HomerError(
      "L1_INVALID",
      `L1.json not found for version ${version}`,
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new HomerError("L1_INVALID", `invalid L1 JSON for ${version}`, e);
  }
  return validateL1(raw);
}

/**
 * Next freeze version: max existing contracts/vNNN + 1, or v001.
 */
export function nextContractVersion(root: string): string {
  const dir = contractsDir(root);
  if (!existsSync(dir)) return "v001";

  let max = 0;
  for (const name of readdirSync(dir)) {
    const m = /^v(\d{3,})$/.exec(name);
    if (!m) continue;
    const n = parseInt(m[1]!, 10);
    if (n > max) max = n;
  }
  const next = max + 1;
  return `v${String(next).padStart(3, "0")}`;
}
