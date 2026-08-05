# PA: Rules Engine + Stats Rebuild Tests

> **For agentic workers:** Implement task-by-task. Checkboxes track progress.  
> **Parallel-safe:** Write only files listed under ownership.  
> **Spec:** `docs/specs/meta/04-stats-proposals.md` §3, `07-metrics-testing.md` §3.1  
> **工作目录:** `E:\学习软件\AI\Homer`

**Goal:** Prove default-v1 rules emit stable `rule_id`s and `stats rebuild` is idempotent.

**Architecture:** Pure unit/integration tests against existing `src/meta/proposals.ts` (`runProposalRules`) and `src/meta/stats.ts` (`rebuildStats`) using temp dirs + fixture helpers inline in the test file.

**Tech Stack:** TypeScript, Vitest, Node 20+, existing `src/meta/*`.

## Global Constraints

- Node ≥ 20; package `@retr0-rgb-lab/homer`
- Do not modify Homer `src/gate.ts` / `src/freeze.ts` / `src/claim.ts`
- Meta only writes under `.homer-meta/`
- No LLM / no network in tests
- **Owned files only:** `tests/meta/rules-stats.test.ts`  
  If a rule is clearly broken vs spec, you may fix `src/meta/proposals.ts` or `src/meta/stats.ts` **only** — then re-run full `npm test -- tests/meta`

---

### Task 1: Rules engine fixture triggers ≥3 rule_ids

**Files:**
- Create: `tests/meta/rules-stats.test.ts`
- Read: `src/meta/proposals.ts`, `src/meta/init.ts`, `src/meta/brief.ts`, `src/meta/wave.ts`, `src/meta/outcome.ts`, `src/meta/events.ts`

**Interfaces:**
- Consumes: `initMeta`, `prepareBrief`, `openWave`, `recordOutcome`, `recordEvent`, `closeWave`, `listProposals`, `rebuildStats`, `readStatsGlobal`
- Produces: test file proving `R_PARALLEL_FRICTION`, `R_OPEN_Q`, `R_ACCEPT_FLAP` (and optionally more) appear after close

- [x] **Step 1: Create test file with fixture helper**

Create `tests/meta/rules-stats.test.ts`:

```typescript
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
    await recordOutcome({
      root,
      claimId: "c-oq",
      waveId: "w001",
      gateResult: "failed",
      errorCode: "OPEN_QUESTIONS",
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
```

- [x] **Step 2: Run tests**

```bash
npm test -- tests/meta/rules-stats.test.ts
```

Expected: PASS (2 tests). If FAIL because a rule_id missing, open `src/meta/proposals.ts` `runProposalRules` and adjust trigger conditions only as needed to match `docs/specs/meta/04-stats-proposals.md` table — then re-run.

- [x] **Step 3: Commit (optional if user asked; otherwise leave staged-ready)**

```bash
git add tests/meta/rules-stats.test.ts
# only if you fixed production code:
# git add src/meta/proposals.ts src/meta/stats.ts
git commit -m "test(meta): rules engine ≥3 rule_ids and stats rebuild idempotent"
```

## Acceptance

- [x] `npm test -- tests/meta/rules-stats.test.ts` green
- [x] ≥3 distinct `rule_id` asserted
- [x] stats rebuild twice yields same counters
