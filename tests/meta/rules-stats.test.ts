import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { initMeta } from "../../src/meta/init.js";
import { prepareBrief } from "../../src/meta/brief.js";
import { openWave, closeWave } from "../../src/meta/wave.js";
import { recordOutcome } from "../../src/meta/outcome.js";
import { recordEvent } from "../../src/meta/events.js";
import { listProposals } from "../../src/meta/board.js";
import { rebuildStats } from "../../src/meta/stats.js";
import { readStatsGlobal } from "../../src/meta/board.js";

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "meta-rules-"));
  mkdirSync(join(root, ".homer", "contracts", "v001"), { recursive: true });
  mkdirSync(join(root, ".homer", "claims"), { recursive: true });
  writeFileSync(
    join(root, ".homer", "contracts", "current.json"),
    JSON.stringify({
      version: "v001",
      frozen_at: "2026-08-05T00:00:00.000Z",
      approved_by: "human",
    }),
  );
  return root;
}

function writeClaim(
  root: string,
  id: string,
  status: string,
  paths: string[],
): void {
  writeFileSync(
    join(root, ".homer", "claims", `${id}.json`),
    JSON.stringify({
      schema_version: 1,
      claim_id: id,
      contract_version: "v001",
      owner: "t",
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
      files_touched: paths[0] ? [paths[0].replace("/**", "/x.ts")] : [],
      evidence: { commands: [] },
      decisions: [],
      open_questions: id === "c-oq" ? ["q1"] : [],
    }),
  );
}

describe("meta rules + stats", () => {
  it("close emits ≥3 distinct rule_ids under fixture load", async () => {
    const root = makeRoot();
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
    writeClaim(root, "c-ok", "completed", ["src/a/**"]);
    writeClaim(root, "c-fail", "active", ["src/b/**"]);
    writeClaim(root, "c-oq", "active", ["src/c/**"]);

    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c-ok", "c-fail", "c-oq"],
      dispatchLog: {
        decomposition_summary: "three",
        parallel_groups: [["c-ok", "c-fail", "c-oq"]],
      },
    });

    await recordOutcome({ root, claimId: "c-ok", waveId: "w001" });
    await recordOutcome({
      root,
      claimId: "c-fail",
      waveId: "w001",
      gateResult: "failed",
      fromCliJson: JSON.stringify({
        ok: false,
        code: "ACCEPTANCE_FAILED",
        message: "x",
      }),
      recoveryAction: "retry_same_claim",
    });
    // Second ACCEPTANCE_* in the same wave window (spec: R_ACCEPT_FLAP ≥2);
    // open_questions still come from return.json for R_OPEN_Q.
    await recordOutcome({
      root,
      claimId: "c-oq",
      waveId: "w001",
      gateResult: "failed",
      errorCode: "ACCEPTANCE_MISSING",
      recoveryAction: "escalate_contract",
    });
    await recordEvent({
      root,
      waveId: "w001",
      kind: "lease_conflict",
      errorCode: "CLAIM_CONFLICT",
    });

    const { proposalIds } = await closeWave({ root, waveId: "w001" });
    const props = listProposals(root);
    const ruleIds = new Set(props.map((p) => p.rule_id));
    // Expect at least these from default-v1 under this fixture
    expect(ruleIds.has("R_PARALLEL_FRICTION")).toBe(true);
    expect(ruleIds.has("R_OPEN_Q")).toBe(true);
    expect(ruleIds.has("R_ACCEPT_FLAP") || ruleIds.has("R_REPEAT_FAIL")).toBe(
      true,
    );
    expect(ruleIds.size).toBeGreaterThanOrEqual(3);
    expect(proposalIds.length).toBeGreaterThanOrEqual(3);
  });

  it("stats rebuild is idempotent", async () => {
    const root = makeRoot();
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
    writeClaim(root, "c1", "completed", ["src/**"]);
    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c1"],
      dispatchLog: { decomposition_summary: "s", parallel_groups: [] },
    });
    await recordOutcome({ root, claimId: "c1", waveId: "w001" });
    await closeWave({ root, waveId: "w001" });

    const a = await rebuildStats(root);
    const b = await rebuildStats(root);
    expect(b.outcomes_total).toBe(a.outcomes_total);
    expect(b.gate_passed).toBe(a.gate_passed);
    expect(b.waves_closed).toBe(a.waves_closed);
    expect(b.proposals_total).toBe(a.proposals_total);
    const g = readStatsGlobal(root);
    expect(g?.outcomes_total).toBe(a.outcomes_total);
  });
});
