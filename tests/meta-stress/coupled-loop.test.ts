/**
 * Suite MS — Coupled Homer + Meta loop.
 * Spec: docs/specs/meta/stress/10-coupled-loop.md v1.0 / v1.1
 *
 * Dual-binary discipline: meta companion must not break Homer or rewrite contracts.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  claimCli,
  freezeCli,
  greenWaveReturn,
  writeDraft,
  writeReturn,
} from "../helpers/board.js";
import { seedMetaBoard, tempMetaRoot } from "../helpers/meta-board.js";
import {
  parseMetaJson,
  spawnMeta,
} from "../helpers/spawn-homer-meta.js";
import { parseJsonLine, spawnHomer } from "../helpers/spawn-homer.js";

const roots: string[] = [];

afterEach(async () => {
  while (roots.length) {
    const r = roots.pop()!;
    try {
      await rm(r, { recursive: true, force: true });
    } catch {
      /* leave for OS */
    }
  }
});

function track(root: string): string {
  roots.push(root);
  return root;
}

function contractSnapshot(
  root: string,
): { mtimeMs: number; content: string } | null {
  const p = join(root, ".homer", "contracts", "current.json");
  if (!existsSync(p)) return null;
  const st = statSync(p);
  return { mtimeMs: st.mtimeMs, content: readFileSync(p, "utf8") };
}

function assertContractsUntouched(
  root: string,
  before: { mtimeMs: number; content: string } | null,
): void {
  if (!before) return;
  const after = contractSnapshot(root);
  expect(after).not.toBeNull();
  expect(after!.content).toBe(before.content);
  expect(after!.mtimeMs).toBe(before.mtimeMs);
}

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
}

describe("MS-COUPLED coupled-loop", () => {
  it(
    "MS-COUPLED-1: prepare→open→gate→outcome→close green; report m1/m2/m3",
    async () => {
    const root = track(await mkdtemp(join(tmpdir(), "ms-coupled1-")));
    await writeDraft(root, undefined, { useGreenWave: true });
    await freezeCli(root);
    expect(
      await claimCli(root, { paths: "src/**", owner: "ms", id: "c-ok" }),
    ).toBe(0);
    await writeReturn(root, "c-ok", greenWaveReturn("c-ok", ["src/a.ts"]));

    // Snapshot after freeze — meta must not rewrite contracts
    const beforeMeta = contractSnapshot(root)!;

    const spawnOpts = { root, timeoutMs: 30_000 };
    let r = await spawnMeta(["init", "--json"], spawnOpts);
    expect(r.exitCode).toBe(0);
    r = await spawnMeta(["prepare", "--id", "b1", "--json"], spawnOpts);
    expect(r.exitCode).toBe(0);
    const prep = parseMetaJson(r.stdout);
    expect(prep.brief_hash).toMatch(/^[a-f0-9]{64}$/);

    r = await spawnMeta(
      [
        "wave",
        "open",
        "--id",
        "w001",
        "--brief-id",
        "b1",
        "--claims",
        "c-ok",
        "--json",
      ],
      spawnOpts,
    );
    expect(r.exitCode).toBe(0);

    const gate = await spawnHomer(["gate", "--claim", "c-ok"], {
      root,
      timeoutMs: 30_000,
    });
    expect(gate.exitCode).toBe(0);

    r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c-ok",
        "--wave",
        "w001",
        "--json",
      ],
      spawnOpts,
    );
    expect(r.exitCode).toBe(0);

    r = await spawnMeta(["wave", "close", "--id", "w001", "--json"], spawnOpts);
    expect(r.exitCode).toBe(0);
    const closed = parseMetaJson(r.stdout);
    expect(closed.ok).toBe(true);
    expect(closed.status).toBe("closed");

    const report = closed.report as Record<string, unknown>;
    expect(report).toBeTruthy();
    expect(report.m1_repeat_failure).toBeTypeOf("object");
    expect(report.m2_parallel_friction).toBeTypeOf("object");
    expect(report.m3_recovery).toBeTypeOf("object");

    const claims = report.claims as Array<{
      claim_id: string;
      gate_result: string;
    }>;
    expect(claims.some((c) => c.claim_id === "c-ok" && c.gate_result === "passed")).toBe(
      true,
    );

    const stats = readJson(
      join(root, ".homer-meta", "stats", "global.json"),
    );
    expect(stats.gate_passed).toBe(1);
    expect(stats.gate_failed).toBe(0);

    assertContractsUntouched(root, beforeMeta);

    // Claim status only changed by homer gate (completed)
    const claim = readJson(join(root, ".homer", "claims", "c-ok.json"));
    expect(claim.status).toBe("completed");
  },
  60_000,
  );

  it("MS-COUPLED-5: no .homer-meta → homer still works", async () => {
    const root = track(await mkdtemp(join(tmpdir(), "ms-coupled5-")));
    await mkdir(join(root, ".homer"), { recursive: true });
    expect(existsSync(join(root, ".homer-meta"))).toBe(false);

    const ver = await spawnHomer(["version"], { root });
    expect(ver.exitCode).toBe(0);
    expect(ver.stdout + ver.stderr).toMatch(/\d+\.\d+\.\d+/);

    const st = await spawnHomer(["status"], { root });
    expect(st.exitCode).toBe(0);
    expect(st.stdout).toMatch(/UNFROZEN|status|no current|draft/i);

    expect(existsSync(join(root, ".homer-meta"))).toBe(false);
  });

  it("MS-COUPLED-6: prepare OK without freeze; open → HOMER_UNFROZEN exit 4", async () => {
    const root = track(tempMetaRoot());
    // No .homer / current.json
    let r = await spawnMeta(["init", "--json"], { root });
    expect(r.exitCode).toBe(0);

    r = await spawnMeta(["prepare", "--id", "b1", "--json"], { root });
    expect(r.exitCode).toBe(0);
    const prep = parseMetaJson(r.stdout);
    expect(prep.ok).toBe(true);
    expect(prep.brief_id).toBe("b1");

    r = await spawnMeta(
      [
        "wave",
        "open",
        "--id",
        "w001",
        "--brief-id",
        "b1",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(4);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("HOMER_UNFROZEN");
    expect(j.code).not.toBe("HOMER_NOT_FOUND");
  });

  it("MS-COUPLED-8: close with no outcomes → skipped claims, no gate_passed inflation", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "skip-me",
      claimStatus: "active",
      openWave: true,
      waveId: "w-skip",
    });
    track(root);
    const before = contractSnapshot(root);

    // Intentionally skip record-outcome
    const r = await spawnMeta(
      ["wave", "close", "--id", waveId!, "--json"],
      { root },
    );
    expect(r.exitCode).toBe(0);
    const closed = parseMetaJson(r.stdout);
    expect(closed.ok).toBe(true);

    const report = closed.report as {
      claims: Array<{ claim_id: string; gate_result: string }>;
    };
    const row = report.claims.find((c) => c.claim_id === "skip-me");
    expect(row).toBeTruthy();
    expect(row!.gate_result).toBe("skipped");

    const stats = readJson(
      join(root, ".homer-meta", "stats", "global.json"),
    );
    expect(stats.gate_passed).toBe(0);
    expect(stats.outcomes_total).toBe(0);

    // validate may warn WAVE_EMPTY_CLOSE (non-strict → exit 0)
    const v = await spawnMeta(["validate", "--json"], { root });
    expect(v.exitCode).toBe(0);
    const vj = parseMetaJson(v.stdout);
    const issues = (vj.issues ?? []) as Array<{ code?: string; level?: string }>;
    expect(issues.some((i) => i.code === "WAVE_EMPTY_CLOSE")).toBe(true);

    assertContractsUntouched(root, before);
  });
});
