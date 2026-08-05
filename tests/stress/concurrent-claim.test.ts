/**
 * Multi-process claim race uniqueness (S-RACE-1..3).
 * Spec: docs/specs/stress/04-concurrency.md v1.1
 *
 * Hard oracles — no describe.skip; 0 whole-suite retries.
 */
import { describe, it, expect } from "vitest";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { listActiveClaims } from "../../src/board.js";
import { conflicts } from "../../src/lease.js";
import type { Claim } from "../../src/types.js";
import { writeDraft, freezeCli } from "../helpers/board.js";
import { spawnHomer, parseJsonLine } from "../helpers/spawn-homer.js";

const RACE_TIMEOUT_MS = 60_000;

async function setupFrozenBoard(
  allowed_paths: string[],
): Promise<{ root: string; cleanup: () => Promise<void> }> {
  const root = await mkdtemp(join(tmpdir(), "homer-race-"));
  await writeDraft(root, { allowed_paths });
  await freezeCli(root);
  return {
    root,
    cleanup: async () => {
      await rm(root, { recursive: true, force: true });
    },
  };
}

/** Spawn N concurrent claim processes (real OS processes). No retries. */
async function raceClaim(
  root: string,
  opts: {
    n: number;
    path: string;
    ownerPrefix?: string;
    idPrefix?: string;
  },
): Promise<
  Array<{ exitCode: number; stdout: string; stderr: string; index: number }>
> {
  const ownerPrefix = opts.ownerPrefix ?? "racer";
  const idPrefix = opts.idPrefix ?? "claim-race";
  const jobs = Array.from({ length: opts.n }, (_, i) =>
    spawnHomer(
      [
        "--json",
        "claim",
        "--paths",
        opts.path,
        "--owner",
        `${ownerPrefix}-${i}`,
        "--id",
        `${idPrefix}-${i}`,
      ],
      { root, timeoutMs: RACE_TIMEOUT_MS },
    ).then((r) => ({ ...r, index: i })),
  );
  return Promise.all(jobs);
}

function countActiveConflicting(root: string, paths: string[]): number {
  return listActiveClaims(root).filter((c) =>
    conflicts(c.allowed_paths, paths),
  ).length;
}

/** Disk scan: active claims (status===active) under .homer/claims. */
async function listActiveFromDisk(root: string): Promise<Claim[]> {
  const dir = join(root, ".homer", "claims");
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const out: Claim[] = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    try {
      const raw = await readFile(join(dir, name), "utf8");
      const claim = JSON.parse(raw) as Claim;
      if (claim.status === "active") out.push(claim);
    } catch {
      /* skip corrupt */
    }
  }
  return out;
}

describe("S-RACE multi-process claim uniqueness", () => {
  it(
    "S-RACE-1: N=8 same path → exactly 1 active, 1 exit 0, N-1 nonzero",
    async () => {
      const path = "src/race-target.ts";
      const N = 8;
      const { root, cleanup } = await setupFrozenBoard(["src/**", "tests/**"]);
      try {
        const results = await raceClaim(root, {
          n: N,
          path,
          ownerPrefix: "racer",
          idPrefix: "claim-race",
        });

        const ok = results.filter((r) => r.exitCode === 0);
        const fail = results.filter((r) => r.exitCode !== 0);

        expect(ok.length, `expected 1 success, got ${ok.length}`).toBe(1);
        expect(fail.length).toBe(N - 1);

        // Hard: lease uniqueness
        expect(countActiveConflicting(root, [path])).toBe(1);
        const active = await listActiveFromDisk(root);
        const conflicting = active.filter((c) =>
          conflicts(c.allowed_paths, [path]),
        );
        expect(conflicting.length).toBe(1);

        // Should: failures report CLAIM_CONFLICT when JSON-parseable
        for (const r of fail) {
          const j = parseJsonLine(r.stdout);
          if (j) {
            expect(j.ok).toBe(false);
            expect(j.code).toBe("CLAIM_CONFLICT");
          }
        }
      } finally {
        await cleanup();
      }
    },
    RACE_TIMEOUT_MS,
  );

  it(
    "S-RACE-2: 4 disjoint paths all succeed → 4 active",
    async () => {
      const paths = ["pkg/a/**", "pkg/b/**", "pkg/c/**", "pkg/d/**"];
      const { root, cleanup } = await setupFrozenBoard([
        "src/**",
        "tests/**",
        "pkg/**",
      ]);
      try {
        const results = await Promise.all(
          paths.map((p, i) =>
            spawnHomer(
              [
                "--json",
                "claim",
                "--paths",
                p,
                "--owner",
                `disjoint-${i}`,
                "--id",
                `claim-disjoint-${i}`,
              ],
              { root, timeoutMs: RACE_TIMEOUT_MS },
            ),
          ),
        );

        expect(results.every((r) => r.exitCode === 0)).toBe(true);
        expect(listActiveClaims(root).length).toBe(4);
        for (const p of paths) {
          expect(countActiveConflicting(root, [p])).toBe(1);
        }
      } finally {
        await cleanup();
      }
    },
    RACE_TIMEOUT_MS,
  );

  it(
    "S-RACE-3: release then concurrent reclaim → exactly 1 winner",
    async () => {
      const path = "src/race-target.ts";
      const N = 4;
      const { root, cleanup } = await setupFrozenBoard(["src/**", "tests/**"]);
      try {
        const first = await spawnHomer(
          [
            "--json",
            "claim",
            "--paths",
            path,
            "--owner",
            "holder",
            "--id",
            "claim-holder",
          ],
          { root },
        );
        expect(first.exitCode).toBe(0);
        expect(countActiveConflicting(root, [path])).toBe(1);

        const rel = await spawnHomer(["--json", "release", "claim-holder"], {
          root,
        });
        expect(rel.exitCode).toBe(0);
        expect(countActiveConflicting(root, [path])).toBe(0);

        const results = await raceClaim(root, {
          n: N,
          path,
          ownerPrefix: "reclaim",
          idPrefix: "claim-reclaim",
        });

        const ok = results.filter((r) => r.exitCode === 0);
        expect(ok.length).toBe(1);
        expect(results.filter((r) => r.exitCode !== 0).length).toBe(N - 1);
        expect(countActiveConflicting(root, [path])).toBe(1);
      } finally {
        await cleanup();
      }
    },
    RACE_TIMEOUT_MS,
  );
});
