/**
 * Suite MS — Proposals & Loop Pollution
 * Spec: docs/specs/meta/stress/08-proposals-loop.md v1.1
 *
 * Covers: MS-LOOP-1,3,4,5,9 + MS-GAME-1,1b
 * Domain APIs + meta-board helpers (no concurrent/chaos/gate/coupled).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  seedClaim,
  seedHomerCurrent,
  seedMetaBoard,
  tempMetaRoot,
} from "../helpers/meta-board.js";
import {
  listProposals,
  writePlaybook,
  writeProposal,
} from "../../src/meta/board.js";
import { prepareBrief } from "../../src/meta/brief.js";
import { initMeta } from "../../src/meta/init.js";
import { recordEvent } from "../../src/meta/events.js";
import { recordOutcome } from "../../src/meta/outcome.js";
import {
  promoteProposal,
  rejectProposal,
} from "../../src/meta/proposals.js";
import type { Playbook, Proposal } from "../../src/meta/types.js";
import { validateMeta } from "../../src/meta/validate.js";
import { closeWave, openWave } from "../../src/meta/wave.js";

describe("MS proposals-loop (MS-LOOP / MS-GAME)", () => {
  it("MS-LOOP-1: close emits ≥3 distinct rule_ids; status=proposed", async () => {
    // Pattern aligned with tests/meta/rules-stats.test.ts (Meta-C fixture load)
    const root = tempMetaRoot();
    seedHomerCurrent(root);
    seedClaim(root, "c-ok", "completed", ["src/a/**"]);
    seedClaim(root, "c-fail", "active", ["src/b/**"]);
    seedClaim(root, "c-oq", "active", ["src/c/**"]);
    // open_questions for R_OPEN_Q (overwrite seed return.json)
    mkdirSync(join(root, ".homer", "evidence", "c-oq"), { recursive: true });
    writeFileSync(
      join(root, ".homer", "evidence", "c-oq", "return.json"),
      JSON.stringify({
        schema_version: 1,
        claim_id: "c-oq",
        contract_version: "v001",
        files_touched: ["src/c/x.ts"],
        evidence: { commands: [] },
        decisions: [],
        open_questions: ["q1"],
      }),
    );

    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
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
    // Second ACCEPTANCE_* in same wave (R_ACCEPT_FLAP ≥2)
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

    expect(ruleIds.has("R_PARALLEL_FRICTION")).toBe(true);
    expect(ruleIds.has("R_OPEN_Q")).toBe(true);
    expect(ruleIds.has("R_ACCEPT_FLAP") || ruleIds.has("R_REPEAT_FAIL")).toBe(
      true,
    );
    expect(ruleIds.size).toBeGreaterThanOrEqual(3);
    expect(proposalIds.length).toBeGreaterThanOrEqual(3);
    expect(props.every((p) => p.status === "proposed")).toBe(true);
  });

  it("MS-LOOP-3: hand playbook without source_proposal → warn PLAYBOOK_NO_PROPOSAL", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "completed",
      openWave: false,
    });
    const pb: Playbook = {
      schema_version: 1,
      playbook_id: "pb_hand",
      status: "active",
      kind: "recovery",
      title: "hand-written",
      body: "manual playbook no source",
      promoted_at: new Date().toISOString(),
      promoted_by: "hacker",
      priority: 1,
    };
    await writePlaybook(root, pb);
    const issues = validateMeta(root);
    expect(
      issues.some(
        (i) => i.level === "warn" && i.code === "PLAYBOOK_NO_PROPOSAL",
      ),
    ).toBe(true);
  });

  it("MS-LOOP-4: promote → prepare includes playbook in applied + d-hints body", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "completed",
      openWave: false,
    });
    const pr: Proposal = {
      schema_version: 1,
      proposal_id: "p_loop4",
      status: "proposed",
      kind: "path_split",
      title: "split paths",
      body: "UNIQUE_LOOP4_BODY tighten prefix src/foo",
      evidence_refs: [],
      confidence: "medium",
      created_at: new Date().toISOString(),
      source_wave_id: "w001",
      rule_id: "R_PATH_TOUCH",
    };
    await writeProposal(root, pr);
    const pb = await promoteProposal({
      root,
      proposalId: "p_loop4",
      promotedBy: "tester",
    });

    const brief = await prepareBrief({ root, briefId: "b-after-promote" });
    expect(brief.playbooks_applied.some((p) => p.id === pb.playbook_id)).toBe(
      true,
    );
    // path_split → d2
    expect(
      brief.d2_path_split_hints.some((h) => h.includes("UNIQUE_LOOP4_BODY")),
    ).toBe(true);
    // ensure body surfaces in at least one of d1/d2/d5
    const allHints = [
      ...brief.d1_decomposition_hints,
      ...brief.d2_path_split_hints,
      ...brief.d5_recovery_hints,
    ];
    expect(allHints.some((h) => h.includes("UNIQUE_LOOP4_BODY"))).toBe(true);
  });

  it("MS-LOOP-5: reject then promote fails PROPOSAL_NOT_OPEN", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "completed",
      openWave: false,
    });
    const pr: Proposal = {
      schema_version: 1,
      proposal_id: "p_rej",
      status: "proposed",
      kind: "recovery",
      title: "t",
      body: "b",
      evidence_refs: [],
      confidence: "low",
      created_at: new Date().toISOString(),
      source_wave_id: "w001",
      rule_id: "R_OPEN_Q",
    };
    await writeProposal(root, pr);
    await rejectProposal({ root, proposalId: "p_rej", reason: "nope" });
    await expect(
      promoteProposal({ root, proposalId: "p_rej" }),
    ).rejects.toMatchObject({ code: "PROPOSAL_NOT_OPEN" });
    expect(
      listProposals(root).find((p) => p.proposal_id === "p_rej")?.status,
    ).toBe("rejected");
  });

  it("MS-LOOP-9: proposed (not promoted) must NOT appear as playbook in prepare", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "completed",
      openWave: false,
    });
    const secretBody = "UNIQUE_PROPOSED_ONLY_BODY_MUST_NOT_INJECT";
    const pr: Proposal = {
      schema_version: 1,
      proposal_id: "p_only_proposed",
      status: "proposed",
      kind: "recovery",
      title: "proposed only",
      body: secretBody,
      evidence_refs: [],
      confidence: "high",
      created_at: new Date().toISOString(),
      source_wave_id: "w001",
      rule_id: "R_REPEAT_FAIL",
    };
    await writeProposal(root, pr);

    const brief = await prepareBrief({ root, briefId: "b-proposed-only" });
    expect(
      brief.playbooks_applied.some(
        (p) => p.id === "p_only_proposed" || p.id === "pb_p_only_proposed",
      ),
    ).toBe(false);
    const allHints = [
      ...brief.d1_decomposition_hints,
      ...brief.d2_path_split_hints,
      ...brief.d5_recovery_hints,
    ].join("\n");
    expect(allHints).not.toContain(secretBody);
  });

  it("MS-GAME-1: active + from-homer without gate-result → USAGE", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c-active",
      claimStatus: "active",
      openWave: true,
      waveId: "w-game1",
    });
    await expect(
      recordOutcome({
        root,
        claimId: "c-active",
        waveId: waveId!,
        fromHomer: true,
      }),
    ).rejects.toMatchObject({ code: "USAGE" });
  });

  it("MS-GAME-1b: active + explicit gate-result passed → allowed (exit 0 / resolves)", async () => {
    // Honest hole (v1): explicit gate-result passed is allowed; not treated as FAR.
    const { root, waveId } = await seedMetaBoard({
      claimId: "c-active2",
      claimStatus: "active",
      openWave: true,
      waveId: "w-game1b",
    });
    const outcome = await recordOutcome({
      root,
      claimId: "c-active2",
      waveId: waveId!,
      fromHomer: true,
      gateResult: "passed",
    });
    expect(outcome.gate_result).toBe("passed");
    expect(outcome.source).toBe("from_homer");
  });
});
