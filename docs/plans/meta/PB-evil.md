# PB: Evil Fixtures E2–E7

> **For agentic workers:** Implement task-by-task.  
> **Parallel-safe:** Only create `tests/meta/evil.test.ts`  
> **Spec:** `docs/specs/meta/07-metrics-testing.md` §4 E1–E7  
> **工作目录:** `E:\学习软件\AI\Homer`

**Goal:** Cover adversarial Meta-C cases not fully isolated in integration.test.ts (E2 orphan outcome, E3/E6 hand-written playbook warn, promote non-open → exit 4).

**Architecture:** Temp-dir board surgery + direct API (`validateMeta`, `promoteProposal`, `writePlaybook`).

**Tech Stack:** Vitest, existing meta modules.

## Global Constraints

- Node ≥ 20
- No changes to `src/gate.ts` / freeze / claim
- **Write only:** `tests/meta/evil.test.ts`
- E1/E4/E5/E7 already partially covered in `tests/meta/integration.test.ts` — re-assert here for checklist completeness or skip duplicates with clear comments

---

### Task 1: Evil test suite

**Files:**
- Create: `tests/meta/evil.test.ts`
- Read: `src/meta/validate.ts`, `src/meta/proposals.ts`, `src/meta/board.ts`, `src/meta/init.ts`

**Interfaces:**
- Consumes: `initMeta`, `prepareBrief`, `openWave`, `recordOutcome`, `closeWave`, `validateMeta`, `promoteProposal`, `writePlaybook` (from board), `writeOutcome` if needed
- Produces: tests for E2, E3/E6, promote PROPOSAL_NOT_OPEN

- [x] **Step 1: Write `tests/meta/evil.test.ts`**

```typescript
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { initMeta } from "../../src/meta/init.js";
import { prepareBrief } from "../../src/meta/brief.js";
import { openWave, closeWave } from "../../src/meta/wave.js";
import { recordOutcome } from "../../src/meta/outcome.js";
import { validateMeta } from "../../src/meta/validate.js";
import {
  writeOutcome,
  writePlaybook,
  writeProposal,
  listProposals,
} from "../../src/meta/board.js";
import { promoteProposal, rejectProposal } from "../../src/meta/proposals.js";
import { MetaError } from "../../src/meta/errors.js";
import type { Outcome, Playbook, Proposal } from "../../src/meta/types.js";

function rootWithHomer(): string {
  const root = mkdtempSync(join(tmpdir(), "meta-evil-"));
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
  mkdirSync(join(root, ".homer", "evidence", "c1"), { recursive: true });
  writeFileSync(
    join(root, ".homer", "evidence", "c1", "return.json"),
    JSON.stringify({
      schema_version: 1,
      claim_id: "c1",
      contract_version: "v001",
      files_touched: [],
      evidence: { commands: [] },
      decisions: [],
      open_questions: [],
    }),
  );
  return root;
}

describe("meta evil fixtures E2–E7", () => {
  it("E2: outcome wave missing → WAVE_ORPHAN_OUTCOME", async () => {
    const root = rootWithHomer();
    await initMeta({ root });
    const orphan: Outcome = {
      schema_version: 1,
      claim_id: "orphan",
      wave_id: "w-missing",
      contract_version: "v001",
      recorded_at: new Date().toISOString(),
      gate_result: "passed",
    };
    await writeOutcome(root, orphan);
    const issues = validateMeta(root);
    expect(issues.some((i) => i.code === "WAVE_ORPHAN_OUTCOME")).toBe(true);
  });

  it("E3/E6: playbook without source_proposal_id → warn", async () => {
    const root = rootWithHomer();
    await initMeta({ root });
    const pb: Playbook = {
      schema_version: 1,
      playbook_id: "pb_hand",
      status: "active",
      kind: "recovery",
      title: "hand",
      body: "manual playbook",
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

  it("promote non-proposed → PROPOSAL_NOT_OPEN", async () => {
    const root = rootWithHomer();
    await initMeta({ root });
    const pr: Proposal = {
      schema_version: 1,
      proposal_id: "p_done",
      status: "rejected",
      kind: "recovery",
      title: "x",
      body: "y",
      evidence_refs: [],
      confidence: "low",
      created_at: new Date().toISOString(),
      source_wave_id: "w001",
      rule_id: "R_OPEN_Q",
    };
    await writeProposal(root, pr);
    await expect(
      promoteProposal({ root, proposalId: "p_done" }),
    ).rejects.toMatchObject({ code: "PROPOSAL_NOT_OPEN" });
  });

  it("E7: active claim without gate-result → USAGE", async () => {
    const root = rootWithHomer();
    writeFileSync(
      join(root, ".homer", "claims", "c-active.json"),
      JSON.stringify({
        schema_version: 1,
        claim_id: "c-active",
        contract_version: "v001",
        owner: "a",
        status: "active",
        allowed_paths: ["src/**"],
        forbidden_paths: [],
        created_at: "2026-08-05T00:00:00.000Z",
        updated_at: "2026-08-05T00:00:00.000Z",
      }),
    );
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });
    await openWave({
      root,
      waveId: "w001",
      briefId: "b1",
      claims: ["c-active"],
      dispatchLog: { decomposition_summary: "", parallel_groups: [] },
    });
    await expect(
      recordOutcome({ root, claimId: "c-active", waveId: "w001" }),
    ).rejects.toMatchObject({ code: "USAGE" });
  });

  it("reject then promote fails", async () => {
    const root = rootWithHomer();
    await initMeta({ root });
    const pr: Proposal = {
      schema_version: 1,
      proposal_id: "p1",
      status: "proposed",
      kind: "path_split",
      title: "t",
      body: "b",
      evidence_refs: [],
      confidence: "low",
      created_at: new Date().toISOString(),
      source_wave_id: "w001",
      rule_id: "R_PATH_TOUCH",
    };
    await writeProposal(root, pr);
    await rejectProposal({ root, proposalId: "p1", reason: "no" });
    await expect(
      promoteProposal({ root, proposalId: "p1" }),
    ).rejects.toMatchObject({ code: "PROPOSAL_NOT_OPEN" });
    expect(listProposals(root).find((p) => p.proposal_id === "p1")?.status).toBe(
      "rejected",
    );
  });
});
```

- [x] **Step 2: Run**

```bash
npm test -- tests/meta/evil.test.ts
```

Expected: all PASS.

- [ ] **Step 3: Commit (if authorized)**

```bash
git add tests/meta/evil.test.ts
git commit -m "test(meta): evil fixtures E2 E3/E6 promote reject edges"
```

## Acceptance

- [x] E2 orphan outcome detected
- [x] Hand-written playbook → warn PLAYBOOK_NO_PROPOSAL
- [x] promote non-proposed → PROPOSAL_NOT_OPEN
- [x] E7 USAGE for active claim
