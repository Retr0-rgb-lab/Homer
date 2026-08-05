/**
 * Scale claims stress tests.
 * Spec: docs/specs/stress/07-scale.md v1.1
 *
 * Timeout: 60s per test (N=50 claims acceptable).
 */
import { describe, it, expect } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { listActiveClaims } from "../../src/board.js";
import { createClaim, releaseClaim } from "../../src/claim.js";
import { gateClaim } from "../../src/gate.js";
import {
  writeDraft,
  freezeCli,
  writeReturn,
  greenWaveReturn,
} from "../helpers/board.js";

const TEST_TIMEOUT_MS = 60_000;

/** CI-friendly p95 bound (spec ideal 500ms; 01-metrics allows 2s if annotated). */
const CLAIM_P95_MS = 2_000;

function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1),
  );
  return sortedAsc[idx]!;
}

describe("scale claims (S-SCALE-1..5)", () => {
  it(
    "S-SCALE-1: max_claims=5 → 6th BUDGET_EXCEEDED; release then ok",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "homer-scale-budget-"));
      try {
        await writeDraft(root, {
          budget: { max_claims: 5 },
          allowed_paths: [
            "slot-0/**",
            "slot-1/**",
            "slot-2/**",
            "slot-3/**",
            "slot-4/**",
            "slot-5/**",
          ],
          forbidden_paths: [".homer/contracts/**"],
        });
        await freezeCli(root);

        for (let i = 0; i < 5; i++) {
          const c = await createClaim({
            root,
            paths: [`slot-${i}/**`],
            owner: `o${i}`,
            id: `c${i}`,
          });
          expect(c.status).toBe("active");
        }
        expect(listActiveClaims(root)).toHaveLength(5);

        await expect(
          createClaim({
            root,
            paths: ["slot-5/**"],
            owner: "o5",
            id: "c5",
          }),
        ).rejects.toMatchObject({ code: "BUDGET_EXCEEDED", exitCode: 4 });

        await releaseClaim({ root, id: "c0" });
        expect(listActiveClaims(root)).toHaveLength(4);

        const again = await createClaim({
          root,
          paths: ["slot-5/**"],
          owner: "o5",
          id: "c5",
        });
        expect(again.status).toBe("active");
        expect(listActiveClaims(root)).toHaveLength(5);
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "S-SCALE-2: 50 disjoint claims; listActive length 50; p95 claim < 2s",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "homer-scale-50-"));
      try {
        // Broad L1; max_claims high enough for 50
        const slots = Array.from({ length: 50 }, (_, i) => `n${i}/**`);
        await writeDraft(root, {
          budget: { max_claims: 100 },
          allowed_paths: slots,
          forbidden_paths: [".homer/contracts/**"],
        });
        await freezeCli(root);

        const durations: number[] = [];
        for (let i = 0; i < 50; i++) {
          const t0 = performance.now();
          const c = await createClaim({
            root,
            paths: [`n${i}/**`],
            owner: `agent-${i}`,
            id: `n${i}`,
          });
          durations.push(performance.now() - t0);
          expect(c.status).toBe("active");
        }

        expect(listActiveClaims(root)).toHaveLength(50);

        const sorted = [...durations].sort((a, b) => a - b);
        const p95 = percentile(sorted, 95);
        // Annotated CI bound: 2s (spec ideal 500ms per 01-metrics)
        expect(p95).toBeLessThan(CLAIM_P95_MS);
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "S-SCALE-3: K=20 claim/release unique ids → active 0",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "homer-scale-jitter-"));
      try {
        await writeDraft(root, {
          allowed_paths: ["src/**", "tests/**"],
          forbidden_paths: [".homer/contracts/**"],
        });
        await freezeCli(root);

        const K = 20;
        const path = "src/**";
        for (let i = 1; i <= K; i++) {
          const id = `claim-jitter-${i}`;
          const c = await createClaim({
            root,
            paths: [path],
            owner: "jitter",
            id,
          });
          expect(c.status).toBe("active");
          const r = await releaseClaim({ root, id });
          expect(r.status).toBe("released");
          // Path free again for next unique id
          expect(listActiveClaims(root)).toHaveLength(0);
        }

        expect(listActiveClaims(root)).toHaveLength(0);
        // No active∧current on path P
        expect(
          listActiveClaims(root).some((c) =>
            c.allowed_paths.includes(path),
          ),
        ).toBe(false);
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "S-SCALE-4: large files_touched (200 paths) gate ok",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "homer-scale-files-"));
      try {
        // green-wave style single acceptance so greenWaveReturn aligns
        await writeDraft(
          root,
          {
            allowed_paths: ["src/**"],
            forbidden_paths: [".homer/contracts/**"],
          },
          { useGreenWave: true },
        );
        await freezeCli(root);

        await createClaim({
          root,
          paths: ["src/**"],
          owner: "bulk",
          id: "big",
        });

        const files = Array.from(
          { length: 200 },
          (_, i) => `src/f-${i}.ts`,
        );
        // gate only matches path strings — files need not exist
        await writeReturn(root, "big", greenWaveReturn("big", files));

        const result = await gateClaim({ root, claimId: "big" });
        expect(result.claim.status).toBe("completed");
        expect(listActiveClaims(root)).toHaveLength(0);
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "S-SCALE-5: multi-pattern claim (30 literals) conflicts on one intersect",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "homer-scale-multi-"));
      try {
        const literals = Array.from(
          { length: 30 },
          (_, i) => `src/p-${i}.ts`,
        );
        await writeDraft(root, {
          allowed_paths: ["src/**"],
          forbidden_paths: [".homer/contracts/**"],
        });
        await freezeCli(root);

        const c1 = await createClaim({
          root,
          paths: literals,
          owner: "multi",
          id: "many",
        });
        expect(c1.allowed_paths).toHaveLength(30);
        expect(c1.status).toBe("active");

        // Second claim intersects one literal path
        await expect(
          createClaim({
            root,
            paths: ["src/p-15.ts"],
            owner: "other",
            id: "one",
          }),
        ).rejects.toMatchObject({ code: "CLAIM_CONFLICT" });

        // Non-intersecting path still ok
        const ok = await createClaim({
          root,
          paths: ["src/other.ts"],
          owner: "ok",
          id: "ok",
        });
        expect(ok.status).toBe("active");
        expect(listActiveClaims(root)).toHaveLength(2);
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
    TEST_TIMEOUT_MS,
  );
});
