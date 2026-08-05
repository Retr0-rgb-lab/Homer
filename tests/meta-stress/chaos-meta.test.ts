/**
 * Meta board chaos / FS stress tests.
 * Spec: docs/specs/meta/stress/05-chaos.md v1.1
 *
 * silent_corruption = 0: corrupt board must fail-loud, never pretend healthy.
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { atomicWriteJson } from "../../src/fsutil.js";
import {
  listOutcomes,
  listWaves,
  readBrief,
  readConfig,
  readWaveReport,
} from "../../src/meta/board.js";
import { MetaError } from "../../src/meta/errors.js";
import { initMeta } from "../../src/meta/init.js";
import { recordOutcome } from "../../src/meta/outcome.js";
import { findMetaRepoRoot } from "../../src/meta/root.js";
import { assertValidate, validateMeta } from "../../src/meta/validate.js";
import { closeWave } from "../../src/meta/wave.js";
import {
  seedHomerCurrent,
  seedMetaBoard,
  tempMetaRoot,
} from "../helpers/meta-board.js";
import {
  metaBinPath,
  parseMetaJson,
  spawnMeta,
  type SpawnMetaResult,
} from "../helpers/spawn-homer-meta.js";

const roots: string[] = [];

afterEach(async () => {
  while (roots.length) {
    const r = roots.pop()!;
    await rm(r, { recursive: true, force: true }).catch(() => undefined);
  }
});

function track(root: string): string {
  roots.push(root);
  return root;
}

/** Spawn without injecting --root (MS-CHAOS-7 needs cwd discovery). */
function spawnMetaNoRoot(
  args: string[],
  cwd: string,
  timeoutMs = 30_000,
): Promise<SpawnMetaResult> {
  const bin = metaBinPath();
  if (!existsSync(bin)) {
    throw new Error("homer-meta bin missing; run npm run build");
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, ...args], {
      cwd,
      env: { ...process.env },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      finish(() =>
        reject(new Error(`spawnMetaNoRoot timeout ${timeoutMs}ms: ${args.join(" ")}`)),
      );
    }, timeoutMs);
    child.stdout?.on("data", (d) => (stdout += String(d)));
    child.stderr?.on("data", (d) => (stderr += String(d)));
    child.on("error", (e) => finish(() => reject(e)));
    child.on("close", (code) =>
      finish(() => resolve({ exitCode: code ?? 1, stdout, stderr })),
    );
  });
}

function combined(r: SpawnMetaResult): string {
  return `${r.stdout}\n${r.stderr}`;
}

describe("meta chaos board (MS-CHAOS-1..8)", () => {
  it("MS-CHAOS-1: truncated waves/w001.json — fail-loud, not counted open", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c1",
      openWave: true,
      waveId: "w001",
    });
    track(root);
    const wPath = join(root, ".homer-meta", "waves", `${waveId}.json`);
    writeFileSync(wPath, '{ "wave_id": "w001", "status":', "utf8");

    // Domain list throws (parse/schema) — process must not hang
    expect(() => listWaves(root)).toThrow();

    // validate cannot treat board as healthy open
    expect(() => validateMeta(root)).toThrow();

    const st = await spawnMeta(["status", "--json"], { root });
    expect(st.exitCode).not.toBe(0);
    // must not report open wave as healthy success
    expect(st.stdout).not.toMatch(/"open_waves"\s*:\s*\[\s*"w001"\s*\]/);

    const val = await spawnMeta(["validate", "--json"], { root });
    expect(val.exitCode).not.toBe(0);
    const payload = combined(val);
    expect(payload).toMatch(/error|Unexpected|JSON|SCHEMA|GENERIC|VALIDATE/i);
  });

  it("MS-CHAOS-2: truncated outcomes/c1.json — validate fails; close not silent M*", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "completed",
      openWave: true,
      waveId: "w001",
    });
    track(root);
    await recordOutcome({
      root,
      claimId: "c1",
      waveId: waveId!,
      fromHomer: true,
    });

    const oPath = join(root, ".homer-meta", "outcomes", "c1.json");
    expect(existsSync(oPath)).toBe(true);
    writeFileSync(oPath, '{ "claim_id": "c1",', "utf8");

    expect(() => listOutcomes(root)).toThrow();
    expect(() => validateMeta(root)).toThrow();

    // close must not silently invent metrics / report
    await expect(closeWave({ root, waveId: waveId! })).rejects.toBeTruthy();
    const reportPath = join(root, ".homer-meta", "waves", `${waveId}.report.json`);
    expect(existsSync(reportPath)).toBe(false);

    const closeCli = await spawnMeta(
      ["wave", "close", "--id", waveId!, "--json"],
      { root },
    );
    expect(closeCli.exitCode).not.toBe(0);
    expect(existsSync(reportPath)).toBe(false);
  });

  it("MS-CHAOS-3: delete brief while wave references → BRIEF_MISSING", async () => {
    const { root, briefId } = await seedMetaBoard({
      claimId: "c1",
      openWave: true,
      waveId: "w001",
      briefId: "b1",
    });
    track(root);
    unlinkSync(join(root, ".homer-meta", "briefs", `${briefId}.json`));

    const issues = validateMeta(root);
    expect(issues.some((i) => i.code === "BRIEF_MISSING")).toBe(true);
    expect(() => assertValidate(root)).toThrow(MetaError);

    const val = await spawnMeta(["validate", "--json"], { root });
    expect(val.exitCode).not.toBe(0);
    expect(combined(val)).toMatch(/BRIEF_MISSING/);
  });

  it("MS-CHAOS-4: tamper brief body keep brief_hash → BRIEF_HASH_MISMATCH", async () => {
    const { root, briefId } = await seedMetaBoard({
      claimId: "c1",
      openWave: true,
      waveId: "w001",
      briefId: "b1",
    });
    track(root);
    const b = readBrief(root, briefId)!;
    const oldHash = b.brief_hash;
    await atomicWriteJson(join(root, ".homer-meta", "briefs", `${briefId}.json`), {
      ...b,
      d1_decomposition_hints: ["tampered-chaos"],
      // keep stale brief_hash field + wave still holds old hash
    });
    const re = readBrief(root, briefId)!;
    expect(re.brief_hash).toBe(oldHash);

    const issues = validateMeta(root);
    expect(issues.some((i) => i.code === "BRIEF_HASH_MISMATCH")).toBe(true);
    expect(() => assertValidate(root)).toThrow(MetaError);

    const val = await spawnMeta(["validate", "--json"], { root });
    expect(val.exitCode).not.toBe(0);
    expect(combined(val)).toMatch(/BRIEF_HASH_MISMATCH/);
  });

  it("MS-CHAOS-5/9: junk .homer-tmp-* / *.tmp under waves/ ignored", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c1",
      openWave: true,
      waveId: "w001",
    });
    track(root);
    const dir = join(root, ".homer-meta", "waves");
    writeFileSync(join(dir, ".homer-tmp-junk"), "not-json-garbage", "utf8");
    writeFileSync(
      join(dir, "ghost.json.tmp"),
      JSON.stringify({
        schema_version: 1,
        wave_id: "ghost",
        status: "open",
        brief_id: "b1",
        brief_hash: "x".repeat(64),
        contract_version: "v001",
        planned_claims: [],
        dispatch_log: { decomposition_summary: "junk", parallel_groups: [] },
        opened_at: "2026-08-05T00:00:00.000Z",
      }),
      "utf8",
    );
    writeFileSync(join(dir, "orphan-no-ext"), "garbage", "utf8");

    const waves = listWaves(root);
    expect(waves.map((w) => w.wave_id)).toEqual([waveId]);
    expect(waves.every((w) => w.wave_id !== "ghost")).toBe(true);

    const st = await spawnMeta(["status", "--json"], { root });
    expect(st.exitCode).toBe(0);
    const j = parseMetaJson(st.stdout);
    expect(j.open_waves).toEqual([waveId]);

    const val = await spawnMeta(["validate", "--json"], { root });
    expect(val.exitCode).toBe(0);
  });

  it("MS-CHAOS-6: delete config.json → NOT_INITIALIZED (exit 3/1)", async () => {
    const { root } = await seedMetaBoard({ openWave: true, claimId: "c1" });
    track(root);
    const cfg = join(root, ".homer-meta", "config.json");
    unlinkSync(cfg);
    expect(existsSync(cfg)).toBe(false);

    expect(() => readConfig(root)).toThrow(MetaError);
    try {
      readConfig(root);
    } catch (e) {
      expect(e).toMatchObject({ code: "NOT_INITIALIZED", exitCode: 3 });
    }

    // prepare reads config → fail-loud
    const prep = await spawnMeta(["prepare", "--id", "b2", "--json"], { root });
    expect([1, 3]).toContain(prep.exitCode);
    const j = parseMetaJson(prep.stdout);
    expect(j.ok).toBe(false);
    expect(String(j.code)).toMatch(/NOT_INITIALIZED|SCHEMA/);
  });

  it("MS-CHAOS-7: nested parent/.homer + child/.homer-meta → ROOT_MISMATCH exit 3", async () => {
    const parent = track(tempMetaRoot());
    seedHomerCurrent(parent);
    const child = join(parent, "child");
    mkdirSync(child, { recursive: true });
    await initMeta({ root: child });
    expect(existsSync(join(parent, ".homer"))).toBe(true);
    expect(existsSync(join(child, ".homer-meta"))).toBe(true);
    expect(existsSync(join(parent, ".homer-meta"))).toBe(false);
    expect(existsSync(join(child, ".homer"))).toBe(false);

    // Domain: full walk must detect split markers
    expect(() => findMetaRepoRoot(child)).toThrow(MetaError);
    try {
      findMetaRepoRoot(child);
    } catch (e) {
      expect(e).toMatchObject({ code: "ROOT_MISMATCH", exitCode: 3 });
    }

    // CLI without --root, cwd=child (must not inject --root)
    const st = await spawnMetaNoRoot(["status", "--json"], child);
    expect(st.exitCode).toBe(3);
    expect(combined(st)).toMatch(/ROOT_MISMATCH/);

    const val = await spawnMetaNoRoot(["validate", "--json"], child);
    expect(val.exitCode).toBe(3);
    expect(combined(val)).toMatch(/ROOT_MISMATCH/);
  });

  it("MS-CHAOS-8: truncated *.report.json — show fail-loud", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "completed",
      openWave: true,
      waveId: "w001",
    });
    track(root);
    await recordOutcome({
      root,
      claimId: "c1",
      waveId: waveId!,
      fromHomer: true,
    });
    await closeWave({ root, waveId: waveId! });

    const reportPath = join(
      root,
      ".homer-meta",
      "waves",
      `${waveId}.report.json`,
    );
    expect(existsSync(reportPath)).toBe(true);
    const original = readFileSync(reportPath, "utf8");
    expect(original.length).toBeGreaterThan(10);
    writeFileSync(reportPath, '{ "wave_id": "w001", "m1"', "utf8");

    expect(() => readWaveReport(root, waveId!)).toThrow();

    const show = await spawnMeta(
      ["wave", "show", "--id", waveId!, "--json"],
      { root },
    );
    expect(show.exitCode).not.toBe(0);
    const payload = combined(show);
    expect(payload).toMatch(/error|Unexpected|JSON|SCHEMA|GENERIC/i);

    // Must not succeed as if report were valid
    expect(show.stdout).not.toMatch(/"ok"\s*:\s*true/);
  });
});
