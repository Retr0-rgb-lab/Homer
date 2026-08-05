/**
 * Seed minimal .homer + .homer-meta for Suite MS.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initMeta } from "../../src/meta/init.js";
import { prepareBrief } from "../../src/meta/brief.js";
import { openWave } from "../../src/meta/wave.js";

export function tempMetaRoot(): string {
  return mkdtempSync(join(tmpdir(), "ms-meta-"));
}

export function seedHomerCurrent(root: string, version = "v001"): void {
  mkdirSync(join(root, ".homer", "contracts", version), { recursive: true });
  writeFileSync(
    join(root, ".homer", "contracts", "current.json"),
    JSON.stringify({
      version,
      frozen_at: "2026-08-05T00:00:00.000Z",
      approved_by: "human",
    }),
  );
}

export function seedClaim(
  root: string,
  id: string,
  status: string,
  paths: string[] = ["src/**"],
): void {
  mkdirSync(join(root, ".homer", "claims"), { recursive: true });
  writeFileSync(
    join(root, ".homer", "claims", `${id}.json`),
    JSON.stringify({
      schema_version: 1,
      claim_id: id,
      contract_version: "v001",
      owner: "ms",
      status,
      allowed_paths: paths,
      forbidden_paths: [],
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    }),
  );
  mkdirSync(join(root, ".homer", "evidence", id), { recursive: true });
  writeFileSync(
    join(root, ".homer", "evidence", id, "return.json"),
    JSON.stringify({
      schema_version: 1,
      claim_id: id,
      contract_version: "v001",
      files_touched: [paths[0]?.replace("/**", "/x.ts") ?? "src/x.ts"],
      evidence: { commands: [] },
      decisions: [],
      open_questions: [],
    }),
  );
}

export async function seedMetaBoard(opts?: {
  withHomer?: boolean;
  claimId?: string;
  claimStatus?: string;
  openWave?: boolean;
  waveId?: string;
  briefId?: string;
}): Promise<{ root: string; briefId: string; waveId?: string }> {
  const root = tempMetaRoot();
  const withHomer = opts?.withHomer !== false;
  if (withHomer) {
    seedHomerCurrent(root);
    if (opts?.claimId) {
      seedClaim(root, opts.claimId, opts.claimStatus ?? "completed");
    }
  }
  await initMeta({ root });
  const briefId = opts?.briefId ?? "b1";
  await prepareBrief({ root, briefId });
  let waveId = opts?.waveId;
  if (opts?.openWave !== false && withHomer) {
    waveId = waveId ?? "w001";
    await openWave({
      root,
      waveId,
      briefId,
      claims: opts?.claimId ? [opts.claimId] : [],
      dispatchLog: {
        decomposition_summary: "ms seed",
        parallel_groups: opts?.claimId ? [[opts.claimId]] : [],
      },
    });
  }
  return { root, briefId, waveId };
}
