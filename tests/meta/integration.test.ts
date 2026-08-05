import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { prepareBrief } from "../../src/meta/brief.js";
import { recordEvent } from "../../src/meta/events.js";
import { initMeta } from "../../src/meta/init.js";
import { recordOutcome } from "../../src/meta/outcome.js";
import {
  promoteProposal,
  listProposals,
} from "../../src/meta/proposals.js";
import { listOutcomes, readBrief, readWave, readWaveReport } from "../../src/meta/board.js";
import { MetaError } from "../../src/meta/errors.js";
import { assertValidate, validateMeta } from "../../src/meta/validate.js";
import { closeWave, openWave } from "../../src/meta/wave.js";
import { hashBrief } from "../../src/meta/hash.js";
import { atomicWriteJson } from "../../src/fsutil.js";

function fixtureRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "homer-meta-"));
  // minimal .homer freeze + claim
  mkdirSync(join(root, ".homer", "contracts", "v001"), { recursive: true });
  mkdirSync(join(root, ".homer", "claims"), { recursive: true });
  mkdirSync(join(root, ".homer", "evidence", "c1"), { recursive: true });
  writeFileSync(
    join(root, ".homer", "contracts", "current.json"),
    JSON.stringify({
      version: "v001",
      frozen_at: "2026-08-05T00:00:00.000Z",
      approved_by: "human",
    }),
  );
  writeFileSync(
    join(root, ".homer", "claims", "c1.json"),
    JSON.stringify({
      schema_version: 1,
      claim_id: "c1",
      contract_version: "v001",
      owner: "a",
      status: "completed",
      allowed_paths: ["src/**"],
      forbidden_paths: [],
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    }),
  );
  writeFileSync(
    join(root, ".homer", "evidence", "c1", "return.json"),
    JSON.stringify({
      schema_version: 1,
      claim_id: "c1",
      contract_version: "v001",
      files_touched: ["src/a.ts"],
      evidence: { commands: [] },
      decisions: [],
      open_questions: [],
    }),
  );
  // failed claim still active
  writeFileSync(
    join(root, ".homer", "claims", "c2.json"),
    JSON.stringify({
      schema_version: 1,
      claim_id: "c2",
      contract_version: "v001",
      owner: "b",
      status: "active",
      allowed_paths: ["src/b/**"],
      forbidden_paths: [],
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    }),
  );
  mkdirSync(join(root, ".homer", "evidence", "c2"), { recursive: true });
  writeFileSync(
    join(root, ".homer", "evidence", "c2", "return.json"),
    JSON.stringify({
      schema_version: 1,
      claim_id: "c2",
      contract_version: "v001",
      files_touched: ["src/b/x.ts"],
      evidence: { commands: [] },
      decisions: [],
      open_questions: ["need API?"],
    }),
  );
  return root;
}

describe("homer-meta integration", () => {
  const roots: string[] = [];
  afterEach(() => {
    /* temp dirs left for OS cleanup */
  });

  it("full loop: prepare → open → outcomes → event → close → promote → prepare2", async () => {
    const root = fixtureRoot();
    roots.push(root);
    await initMeta({ root });

    const brief = await prepareBrief({ root, briefId: "b1" });
    expect(brief.brief_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(brief.d2_path_split_hints.length).toBeGreaterThan(0);

    const wave = await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c1", "c2"],
      dispatchLog: {
        decomposition_summary: "two claims",
        parallel_groups: [["c1", "c2"]],
      },
    });
    expect(wave.brief_hash).toBe(brief.brief_hash);

    await recordOutcome({
      root,
      claimId: "c1",
      waveId: "w001",
      fromHomer: true,
    });

    const failJson = JSON.stringify({
      ok: false,
      code: "ACCEPTANCE_FAILED",
      message: "nope",
    });
    await recordOutcome({
      root,
      claimId: "c2",
      waveId: "w001",
      gateResult: "failed",
      fromCliJson: failJson,
      recoveryAction: "retry_same_claim",
      fromHomer: true,
    });

    await recordEvent({
      root,
      waveId: "w001",
      kind: "lease_conflict",
      errorCode: "CLAIM_CONFLICT",
    });

    const closed = await closeWave({ root, waveId: "w001" });
    expect(closed.report.m2_parallel_friction.count).toBeGreaterThanOrEqual(1);
    expect(closed.report.m1_repeat_failure.by_class).toBeTypeOf("object");
    expect(closed.report.m3_recovery.by_action.retry_same_claim).toBe(1);
    expect(closed.report.guard_m4_brief.ok).toBe(true);

    const proposals = listProposals(root).filter((p) => p.status === "proposed");
    expect(proposals.length).toBeGreaterThanOrEqual(1);

    // seed another failed wave history to trigger more rules — promote one
    const first = proposals[0]!;
    const pb = await promoteProposal({
      root,
      proposalId: first.proposal_id,
      promotedBy: "tester",
    });

    const brief2 = await prepareBrief({ root, briefId: "b2" });
    expect(brief2.playbooks_applied.some((p) => p.id === pb.playbook_id)).toBe(
      true,
    );

    const issues = validateMeta(root);
    expect(issues.filter((i) => i.level === "error")).toHaveLength(0);
  });

  it("E1 brief hash mismatch fails validate", async () => {
    const root = fixtureRoot();
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c1"],
      dispatchLog: { decomposition_summary: "x", parallel_groups: [] },
    });
    // corrupt brief on disk
    const b = readBrief(root, "b1")!;
    await atomicWriteJson(join(root, ".homer-meta", "briefs", "b1.json"), {
      ...b,
      d1_decomposition_hints: ["tampered"],
      // keep old hash
    });
    const issues = validateMeta(root);
    expect(issues.some((i) => i.code === "BRIEF_HASH_MISMATCH")).toBe(true);
    expect(() => assertValidate(root)).toThrow(MetaError);
  });

  it("E5 closed wave rejects record-outcome", async () => {
    const root = fixtureRoot();
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c1"],
      dispatchLog: { decomposition_summary: "x", parallel_groups: [] },
    });
    await recordOutcome({ root, claimId: "c1", waveId: "w001" });
    await closeWave({ root, waveId: "w001" });
    await expect(
      recordOutcome({ root, claimId: "c1", waveId: "w001" }),
    ).rejects.toMatchObject({ code: "WAVE_NOT_OPEN" });
  });

  it("E7 active claim without gate-result is USAGE", async () => {
    const root = fixtureRoot();
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c2"],
      dispatchLog: { decomposition_summary: "x", parallel_groups: [] },
    });
    await expect(
      recordOutcome({ root, claimId: "c2", waveId: "w001" }),
    ).rejects.toMatchObject({ code: "USAGE" });
  });

  it("failed without error-code is USAGE", async () => {
    const root = fixtureRoot();
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c2"],
      dispatchLog: { decomposition_summary: "x", parallel_groups: [] },
    });
    await expect(
      recordOutcome({
        root,
        claimId: "c2",
        waveId: "w001",
        gateResult: "failed",
      }),
    ).rejects.toMatchObject({ code: "USAGE" });
  });

  it("hash of stored brief matches open binding", async () => {
    const root = fixtureRoot();
    await initMeta({ root });
    const brief = await prepareBrief({ root, briefId: "b1" });
    const recomputed = hashBrief(brief as unknown as Record<string, unknown>);
    expect(recomputed).toBe(brief.brief_hash);
    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: [],
      dispatchLog: { decomposition_summary: "", parallel_groups: [] },
    });
    expect(readWave(root, "w001")?.brief_hash).toBe(brief.brief_hash);
  });

  it("double close fails", async () => {
    const root = fixtureRoot();
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c1"],
      dispatchLog: { decomposition_summary: "x", parallel_groups: [] },
    });
    await recordOutcome({ root, claimId: "c1", waveId: "w001" });
    await closeWave({ root, waveId: "w001" });
    await expect(closeWave({ root, waveId: "w001" })).rejects.toMatchObject({
      code: "WAVE_NOT_OPEN",
    });
    expect(readWaveReport(root, "w001")).not.toBeNull();
    expect(listOutcomes(root)).toHaveLength(1);
  });
});
