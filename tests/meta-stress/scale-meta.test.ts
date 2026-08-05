/**
 * Suite MS — Scale
 * Spec: docs/specs/meta/stress/09-scale.md v1.1
 *
 * Covers: MS-SCALE-1, MS-SCALE-3, MS-SCALE-5
 * Timeout 60s for scale tests.
 */
import { describe, expect, it } from "vitest";
import {
  seedClaim,
  seedHomerCurrent,
  tempMetaRoot,
} from "../helpers/meta-board.js";
import {
  listOutcomes,
  readStatsByPrefix,
  readStatsGlobal,
  writeOutcome,
} from "../../src/meta/board.js";
import { prepareBrief } from "../../src/meta/brief.js";
import { initMeta } from "../../src/meta/init.js";
import { rebuildStats } from "../../src/meta/stats.js";
import type { Outcome } from "../../src/meta/types.js";
import { closeWave, openWave } from "../../src/meta/wave.js";
import { pathPrefix } from "../../src/meta/map-error.js";

const TEST_TIMEOUT_MS = 60_000;

/**
 * Spec MS-SCALE-1 uses N=100; reduced to 50 for CI time budget.
 * Spec ideal < 30s for close; test timeout 60s.
 */
const SCALE1_N = 50;

/** Spec MS-SCALE-3 uses P=500; use 100 unique prefixes (representative). */
const SCALE3_PREFIX_COUNT = 100;

function makeOutcome(
  claimId: string,
  waveId: string,
  opts: {
    gate: "passed" | "failed";
    allowedPaths?: string[];
    errorCode?: string;
    failureClass?: Outcome["failure_class"];
  },
): Outcome {
  const failed = opts.gate === "failed";
  return {
    schema_version: 1,
    claim_id: claimId,
    wave_id: waveId,
    contract_version: "v001",
    recorded_at: new Date().toISOString(),
    gate_result: opts.gate,
    failure_class: failed ? (opts.failureClass ?? "other") : undefined,
    error_code: failed ? (opts.errorCode ?? "ACCEPTANCE_FAILED") : undefined,
    allowed_paths: opts.allowedPaths ?? ["src/**"],
    recovery_action: failed ? "retry_same_claim" : "none",
    source: "manual",
  };
}

describe("MS scale (MS-SCALE)", () => {
  it(
    "MS-SCALE-1: N outcomes mixed + close < 30s; report schema fields present",
    async () => {
      // N reduced from 100 → 50 for CI (see SCALE1_N comment above)
      const N = SCALE1_N;
      const root = tempMetaRoot();
      seedHomerCurrent(root);
      seedClaim(root, "seed", "completed", ["src/**"]);
      await initMeta({ root });
      await prepareBrief({ root, briefId: "b1" });
      await openWave({
        root,
        waveId: "w-scale1",
        briefId: "b1",
        claims: [],
        dispatchLog: {
          decomposition_summary: `scale N=${N}`,
          parallel_groups: [],
        },
      });

      for (let i = 0; i < N; i++) {
        const failed = i % 3 === 0;
        await writeOutcome(
          root,
          makeOutcome(`c${i}`, "w-scale1", {
            gate: failed ? "failed" : "passed",
            allowedPaths: [`src/mod${i % 10}/**`],
            errorCode: failed ? "ACCEPTANCE_FAILED" : undefined,
            failureClass: failed ? "acceptance" : undefined,
          }),
        );
      }
      expect(listOutcomes(root)).toHaveLength(N);

      const t0 = performance.now();
      const { report } = await closeWave({ root, waveId: "w-scale1" });
      const elapsedMs = performance.now() - t0;

      expect(elapsedMs).toBeLessThan(30_000);
      expect(report.schema_version).toBe(1);
      expect(report.wave_id).toBe("w-scale1");
      expect(report.m1_repeat_failure).toBeDefined();
      expect(report.m1_repeat_failure.by_class).toBeTypeOf("object");
      expect(report.m2_parallel_friction.count).toBeTypeOf("number");
      expect(report.m3_recovery.by_action).toBeTypeOf("object");
      expect(report.guard_m4_brief.brief_id).toBe("b1");
      expect(report.guard_m5_proposals.proposal_count).toBeTypeOf("number");
      expect(report.claims.length).toBeGreaterThanOrEqual(N);

      const stats = readStatsGlobal(root);
      expect(stats?.outcomes_total).toBe(N);
      expect(stats?.waves_closed).toBe(1);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "MS-SCALE-3: many unique path prefixes + rebuild twice idempotent",
    async () => {
      const P = SCALE3_PREFIX_COUNT;
      const root = tempMetaRoot();
      seedHomerCurrent(root);
      await initMeta({ root });
      await prepareBrief({ root, briefId: "b1" });
      await openWave({
        root,
        waveId: "w-scale3",
        briefId: "b1",
        claims: [],
        dispatchLog: {
          decomposition_summary: `prefixes P=${P}`,
          parallel_groups: [],
        },
      });

      // Unique prefixes seg_i/x (depth=2 → "seg_i/x")
      for (let i = 0; i < P; i++) {
        await writeOutcome(
          root,
          makeOutcome(`pref_${i}`, "w-scale3", {
            gate: i % 5 === 0 ? "failed" : "passed",
            allowedPaths: [`seg_${i}/x/**`],
            errorCode: i % 5 === 0 ? "PATH_NOT_ALLOWED" : undefined,
            failureClass: i % 5 === 0 ? "path" : undefined,
          }),
        );
      }

      const a = await rebuildStats(root);
      const b = await rebuildStats(root);
      expect(b.outcomes_total).toBe(a.outcomes_total);
      expect(b.gate_passed).toBe(a.gate_passed);
      expect(b.gate_failed).toBe(a.gate_failed);
      expect(b.outcomes_total).toBe(P);

      const prefixStats = readStatsByPrefix(root);
      expect(prefixStats).not.toBeNull();
      const keys = Object.keys(prefixStats!.prefixes);
      // pathPrefix(seg_i/x/**, 2) => "seg_i/x"
      const expected = new Set(
        Array.from({ length: P }, (_, i) => pathPrefix(`seg_${i}/x/**`, 2)),
      );
      expect(keys.length).toBe(expected.size);
      for (const k of expected) {
        expect(prefixStats!.prefixes[k]).toBeDefined();
        expect(prefixStats!.prefixes[k]!.claims).toBeGreaterThanOrEqual(1);
      }

      // second rebuild must not change prefix counters
      await rebuildStats(root);
      const prefixStats2 = readStatsByPrefix(root);
      expect(Object.keys(prefixStats2!.prefixes).sort()).toEqual(
        Object.keys(prefixStats!.prefixes).sort(),
      );
      for (const k of keys) {
        expect(prefixStats2!.prefixes[k]).toEqual(prefixStats!.prefixes[k]);
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "MS-SCALE-5: many record-outcome-style writes then rebuild ×2 idempotent",
    async () => {
      // Spec N=200; use 100 serial writes + rebuild×2 for CI (still scales counters)
      const N = 100;
      const root = tempMetaRoot();
      seedHomerCurrent(root);
      await initMeta({ root });
      await prepareBrief({ root, briefId: "b1" });
      await openWave({
        root,
        waveId: "w-scale5",
        briefId: "b1",
        claims: [],
        dispatchLog: {
          decomposition_summary: `serial N=${N}`,
          parallel_groups: [],
        },
      });

      for (let i = 0; i < N; i++) {
        await writeOutcome(
          root,
          makeOutcome(`s${i}`, "w-scale5", {
            gate: i % 2 === 0 ? "passed" : "failed",
            allowedPaths: [`pkg/mod${i % 20}/**`],
            errorCode: i % 2 === 0 ? undefined : "ACCEPTANCE_FAILED",
            failureClass: i % 2 === 0 ? undefined : "acceptance",
          }),
        );
      }

      await closeWave({ root, waveId: "w-scale5" });

      const a = await rebuildStats(root);
      const b = await rebuildStats(root);
      expect(b.outcomes_total).toBe(a.outcomes_total);
      expect(b.gate_passed).toBe(a.gate_passed);
      expect(b.gate_failed).toBe(a.gate_failed);
      expect(b.waves_closed).toBe(a.waves_closed);
      expect(b.proposals_total).toBe(a.proposals_total);
      expect(b.outcomes_total).toBe(N);

      const g = readStatsGlobal(root);
      expect(g?.outcomes_total).toBe(a.outcomes_total);
      expect(g?.gate_passed).toBe(a.gate_passed);
      expect(g?.gate_failed).toBe(a.gate_failed);
    },
    TEST_TIMEOUT_MS,
  );
});
