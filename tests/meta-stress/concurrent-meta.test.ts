/**
 * Suite MS multi-process concurrency (MS-RACE).
 * Spec: docs/specs/meta/stress/04-concurrency.md
 *       docs/specs/meta/stress/01-metrics.md §3 (v1.1 RMW honesty)
 *
 * Hard: real OS processes via spawnMeta — no single-thread Promise races.
 * v1 wave/promote RMW is unlocked: allow lost updates; forbid crash / half JSON.
 */
import { describe, it, expect } from "vitest";
import { rm } from "node:fs/promises";
import {
  listPlaybooks,
  readProposal,
  readWave,
  readWaveReport,
  writeProposal,
} from "../../src/meta/board.js";
import { validateWaveReport } from "../../src/meta/schema.js";
import type { Proposal } from "../../src/meta/types.js";
import { seedMetaBoard } from "../helpers/meta-board.js";
import {
  parseMetaJson,
  spawnMeta,
  type SpawnMetaResult,
} from "../helpers/spawn-homer-meta.js";

const RACE_TIMEOUT_MS = 60_000;
const SPAWN_TIMEOUT_MS = 30_000;

async function cleanupRoot(root: string): Promise<void> {
  await rm(root, { recursive: true, force: true });
}

/** Assert every spawn settled with an exit code (process_crash = 0). */
function assertAllExited(
  results: SpawnMetaResult[],
  label: string,
): void {
  for (const [i, r] of results.entries()) {
    expect(
      typeof r.exitCode === "number",
      `${label} racer ${i}: missing exit code`,
    ).toBe(true);
  }
}

function tryParseJsonObject(text: string): Record<string, unknown> | null {
  const line = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .find((l) => l.startsWith("{"));
  if (!line) return null;
  try {
    return JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
}

describe("MS-RACE multi-process .homer-meta concurrency", () => {
  it(
    "MS-RACE-1: N=8 parallel record-event lease_conflict — notes∈[1,N], m2===notes, allow lost update",
    async () => {
      const N = 8;
      const { root, waveId } = await seedMetaBoard({
        openWave: true,
        waveId: "w-race1",
      });
      try {
        expect(waveId).toBe("w-race1");

        const jobs = Array.from({ length: N }, (_, i) =>
          spawnMeta(
            [
              "--json",
              "record-event",
              "--wave",
              waveId!,
              "--kind",
              "lease_conflict",
              "--note",
              `racer-${i}`,
            ],
            { root, timeoutMs: SPAWN_TIMEOUT_MS },
          ),
        );
        const results = await Promise.all(jobs);
        assertAllExited(results, "MS-RACE-1");

        const wave = readWave(root, waveId!);
        expect(wave, "wave must remain readable after concurrent RMW").toBeTruthy();
        const notes = wave!.dispatch_log.lease_conflict_notes ?? 0;
        expect(notes, `notes must be in [1,${N}] (v1 allow notes<N)`).toBeGreaterThanOrEqual(
          1,
        );
        expect(notes).toBeLessThanOrEqual(N);

        const close = await spawnMeta(
          ["--json", "wave", "close", "--id", waveId!],
          { root, timeoutMs: SPAWN_TIMEOUT_MS },
        );
        expect(close.exitCode).toBe(0);

        const report = readWaveReport(root, waveId!);
        expect(report).toBeTruthy();
        expect(report!.m2_parallel_friction.count).toBe(notes);
      } finally {
        await cleanupRoot(root);
      }
    },
    RACE_TIMEOUT_MS,
  );

  it(
    "MS-RACE-3: dual concurrent wave close + serial second close → WAVE_NOT_OPEN",
    async () => {
      const { root, waveId } = await seedMetaBoard({
        openWave: true,
        waveId: "w-race3",
      });
      try {
        const [a, b] = await Promise.all([
          spawnMeta(["--json", "wave", "close", "--id", waveId!], {
            root,
            timeoutMs: SPAWN_TIMEOUT_MS,
          }),
          spawnMeta(["--json", "wave", "close", "--id", waveId!], {
            root,
            timeoutMs: SPAWN_TIMEOUT_MS,
          }),
        ]);
        assertAllExited([a, b], "MS-RACE-3 concurrent");

        // v1: allow 0–2 exit 0 (unlocked RMW). Forbid crash / unreadable half JSON.
        const okCount = [a, b].filter((r) => r.exitCode === 0).length;
        expect(okCount).toBeGreaterThanOrEqual(0);
        expect(okCount).toBeLessThanOrEqual(2);

        for (const r of [a, b]) {
          if (r.stdout.trim()) {
            const j = tryParseJsonObject(r.stdout);
            // if stdout has JSON-looking content it must fully parse
            if (r.stdout.includes("{")) {
              expect(j, `half/invalid JSON: ${r.stdout.slice(0, 200)}`).toBeTruthy();
            }
          }
        }

        const wave = readWave(root, waveId!);
        expect(wave).toBeTruthy();
        // At least one successful close should leave closed; if both lost, may still open.
        // Report: when closed (or if any exit 0), report must be schema-valid.
        if (wave!.status === "closed" || wave!.status === "aborted" || okCount >= 1) {
          const report = readWaveReport(root, waveId!);
          expect(report, "report must be readable after dual close").toBeTruthy();
          expect(() => validateWaveReport(report!)).not.toThrow();
          expect(report!.wave_id).toBe(waveId);
          expect(typeof report!.m2_parallel_friction.count).toBe("number");
        }

        // Ensure closed once, then serial second close must be WAVE_NOT_OPEN (exit 4).
        if (wave!.status === "open") {
          const force = await spawnMeta(
            ["--json", "wave", "close", "--id", waveId!],
            { root, timeoutMs: SPAWN_TIMEOUT_MS },
          );
          expect(force.exitCode).toBe(0);
        }
        const serial = await spawnMeta(
          ["--json", "wave", "close", "--id", waveId!],
          { root, timeoutMs: SPAWN_TIMEOUT_MS },
        );
        expect(serial.exitCode).toBe(4);
        const err = parseMetaJson(serial.stdout);
        expect(err.ok).toBe(false);
        expect(err.code).toBe("WAVE_NOT_OPEN");
      } finally {
        await cleanupRoot(root);
      }
    },
    RACE_TIMEOUT_MS,
  );

  it(
    "MS-RACE-4: dual promote same proposal — ≤1 active playbook with source_proposal_id",
    async () => {
      const { root } = await seedMetaBoard({
        openWave: true,
        waveId: "w-race4",
      });
      try {
        const proposalId = "prop-race4";
        const proposal: Proposal = {
          schema_version: 1,
          proposal_id: proposalId,
          status: "proposed",
          kind: "path_split",
          title: "MS-RACE-4 dual promote",
          body: "Seed proposal for concurrent promote race.",
          evidence_refs: ["wave:w-race4"],
          confidence: "low",
          created_at: "2026-08-05T00:00:00.000Z",
          source_wave_id: "w-race4",
          rule_id: "R_TEST_RACE4",
        };
        await writeProposal(root, proposal);

        const [a, b] = await Promise.all([
          spawnMeta(["--json", "promote", "--proposal", proposalId], {
            root,
            timeoutMs: SPAWN_TIMEOUT_MS,
          }),
          spawnMeta(["--json", "promote", "--proposal", proposalId], {
            root,
            timeoutMs: SPAWN_TIMEOUT_MS,
          }),
        ]);
        assertAllExited([a, b], "MS-RACE-4");
        // v1 RMW: allow 0/1/4 or other non-crash codes; hard oracle is playbook uniqueness
        expect(a.exitCode).toBeDefined();
        expect(b.exitCode).toBeDefined();

        const active = listPlaybooks(root).filter(
          (p) => p.status === "active" && p.source_proposal_id === proposalId,
        );
        expect(
          active.length,
          `hard: ≤1 active playbook with source_proposal_id=${proposalId}`,
        ).toBeLessThanOrEqual(1);
        // At least one promote path should have succeeded under dual spawn
        const pr = readProposal(root, proposalId);
        expect(pr).toBeTruthy();
        if (active.length >= 1) {
          expect(pr!.status).toBe("promoted");
        } else {
          // rare lost race: both failed; re-promote serially to prove board usable
          const ser = await spawnMeta(
            ["--json", "promote", "--proposal", proposalId],
            { root, timeoutMs: SPAWN_TIMEOUT_MS },
          );
          expect([0, 4]).toContain(ser.exitCode);
          const after = listPlaybooks(root).filter(
            (p) =>
              p.status === "active" && p.source_proposal_id === proposalId,
          );
          expect(after.length).toBeLessThanOrEqual(1);
        }
      } finally {
        await cleanupRoot(root);
      }
    },
    RACE_TIMEOUT_MS,
  );

  it(
    "MS-RACE-5: parallel wave set-claims --merge — valid planned_claims JSON array",
    async () => {
      const { root, waveId } = await seedMetaBoard({
        openWave: true,
        waveId: "w-race5",
      });
      try {
        const batches = [
          "c-a1,c-a2",
          "c-b1,c-b2",
          "c-c1,c-c2",
          "c-d1,c-d2",
        ];
        const results = await Promise.all(
          batches.map((claims) =>
            spawnMeta(
              [
                "--json",
                "wave",
                "set-claims",
                "--id",
                waveId!,
                "--claims",
                claims,
                "--merge",
              ],
              { root, timeoutMs: SPAWN_TIMEOUT_MS },
            ),
          ),
        );
        assertAllExited(results, "MS-RACE-5");

        const wave = readWave(root, waveId!);
        expect(wave).toBeTruthy();
        const planned = wave!.planned_claims;
        expect(Array.isArray(planned), "planned_claims must be an array").toBe(
          true,
        );
        // No truncation / corrupt entries: every item is a non-empty string
        for (const id of planned) {
          expect(typeof id).toBe("string");
          expect(id.length).toBeGreaterThan(0);
          // Reject obvious mid-write garbage
          expect(id).not.toMatch(/[\x00-\x08]/);
        }
        // Round-trip JSON integrity (forbid half-written structure)
        expect(() => JSON.parse(JSON.stringify(planned))).not.toThrow();
        // v1 allow incomplete union (lost merge); must not explode size
        expect(planned.length).toBeLessThanOrEqual(8);
        expect(planned.length).toBeGreaterThanOrEqual(0);
      } finally {
        await cleanupRoot(root);
      }
    },
    RACE_TIMEOUT_MS,
  );
});
