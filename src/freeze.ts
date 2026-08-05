import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  claimsDir,
  contractsDir,
  currentPath,
  draftDir as defaultDraftDir,
  listAllClaims,
  nextContractVersion,
  writeClaim,
} from "./board.js";
import { HomerError } from "./errors.js";
import { atomicWriteJson, atomicWriteText } from "./fsutil.js";
import { parseL0 } from "./l0.js";
import { validateL1 } from "./schema.js";
import type { Claim, ContractMeta, CurrentPointer, L1 } from "./types.js";

export async function freeze(opts: {
  root: string;
  draftDir?: string;
  approvedBy?: string;
  toolVersion: string;
}): Promise<{ version: string }> {
  const { root, toolVersion } = opts;
  const draft = opts.draftDir ?? defaultDraftDir(root);
  const approvedBy = opts.approvedBy ?? "human";

  const l0Path = join(draft, "L0.md");
  const l1Path = join(draft, "L1.json");

  if (!existsSync(l0Path)) {
    throw new HomerError("L0_INVALID", `missing draft L0.md at ${l0Path}`);
  }
  if (!existsSync(l1Path)) {
    throw new HomerError("L1_INVALID", `missing draft L1.json at ${l1Path}`);
  }

  const l0Text = readFileSync(l0Path, "utf8");
  const l0Result = parseL0(l0Text);
  if (!l0Result.ok) {
    throw new HomerError(
      "L0_INVALID",
      `L0 missing or empty sections: ${l0Result.missing.join(", ")}`,
      { missing: l0Result.missing },
    );
  }

  let draftL1Raw: unknown;
  try {
    draftL1Raw = JSON.parse(readFileSync(l1Path, "utf8"));
  } catch (e) {
    throw new HomerError("L1_INVALID", "draft L1.json is not valid JSON", e);
  }

  // Validate L1 ignoring version: force a schema-valid placeholder first.
  const draftObj =
    draftL1Raw && typeof draftL1Raw === "object"
      ? { ...(draftL1Raw as Record<string, unknown>) }
      : {};
  draftObj.version = "v001"; // temporary for schema; rewritten below
  let validated: L1;
  try {
    validated = validateL1(draftObj);
  } catch (e) {
    if (e instanceof HomerError) throw e;
    throw new HomerError("L1_INVALID", "draft L1 failed schema validation", e);
  }

  const version = nextContractVersion(root);
  const frozenAt = new Date().toISOString();

  const l1: L1 = {
    ...validated,
    schema_version: 1,
    version,
  };

  // Re-validate after version rewrite.
  validateL1(l1);

  const meta: ContractMeta = {
    schema_version: 1,
    version,
    frozen_at: frozenAt,
    approved_by: approvedBy,
    tool_version: toolVersion,
  };

  const versionDir = join(contractsDir(root), version);
  await atomicWriteText(join(versionDir, "L0.md"), l0Text);
  await atomicWriteJson(join(versionDir, "L1.json"), l1);
  await atomicWriteJson(join(versionDir, "meta.json"), meta);

  const current: CurrentPointer = {
    version,
    frozen_at: frozenAt,
    approved_by: approvedBy,
  };
  await atomicWriteJson(currentPath(root), current);

  // Supersede all active claims (any contract version) → released.
  await supersedeActiveClaims(root, frozenAt);

  return { version };
}

async function supersedeActiveClaims(
  root: string,
  now: string,
): Promise<void> {
  const dir = claimsDir(root);
  if (!existsSync(dir)) return;

  // Prefer listAllClaims then filter active — freeze supersedes ALL active.
  const claims = listAllClaims(root);
  for (const claim of claims) {
    if (claim.status !== "active") continue;
    const updated: Claim = {
      ...claim,
      status: "released",
      updated_at: now,
      note: "contract_superseded",
      release_reason: "contract_superseded",
    };
    await writeClaim(root, updated);
  }
}
