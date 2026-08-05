/**
 * Suite MS — Process CLI expansion (MS-CLI beyond meta/cli-process.test.ts)
 * Spec: docs/specs/meta/stress/03-cli-process.md v1.0 / v1.1
 *
 * True subprocess: node bin/homer-meta.js ...
 */
import { describe, expect, it, beforeAll } from "vitest";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnMeta, parseMetaJson, metaBinPath } from "../helpers/spawn-homer-meta.js";
import {
  seedMetaBoard,
  seedHomerCurrent,
  tempMetaRoot,
} from "../helpers/meta-board.js";
import { initMeta } from "../../src/meta/init.js";
import { prepareBrief } from "../../src/meta/brief.js";
import { closeWave, setWaveClaims } from "../../src/meta/wave.js";
import { readBrief } from "../../src/meta/board.js";
import { atomicWriteJson } from "../../src/fsutil.js";
import { runMetaCli } from "../../src/meta/cli.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../..");

async function captureRunMeta(
  argv: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  const prevOut = process.stdout.write;
  const prevErr = process.stderr.write;
  let stdout = "";
  let stderr = "";
  process.stdout.write = ((chunk: string | Uint8Array) => {
    stdout += String(chunk);
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    stderr += String(chunk);
    return true;
  }) as typeof process.stderr.write;
  const prevExit = process.exitCode;
  process.exitCode = undefined;
  try {
    const code = await runMetaCli(argv);
    return { code, stdout, stderr };
  } finally {
    process.stdout.write = prevOut;
    process.stderr.write = prevErr;
    process.exitCode = prevExit;
  }
}

describe("Suite MS process CLI (MS-CLI)", () => {
  beforeAll(() => {
    expect(existsSync(metaBinPath())).toBe(true);
    expect(existsSync(join(REPO, "dist", "meta", "cli.js"))).toBe(true);
  });

  it("MS-CLI-1: version --json → ok true", async () => {
    const root = tempMetaRoot();
    const r = await spawnMeta(["version", "--json"], { root });
    expect(r.exitCode).toBe(0);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(true);
    expect(String(j.version)).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("MS-CLI-2: init + prepare + status → open_waves field", async () => {
    const root = tempMetaRoot();
    seedHomerCurrent(root);

    let r = await spawnMeta(["init", "--json"], { root });
    expect(r.exitCode).toBe(0);
    expect(existsSync(join(root, ".homer-meta", "config.json"))).toBe(true);

    r = await spawnMeta(["prepare", "--id", "b1", "--json"], { root });
    expect(r.exitCode).toBe(0);
    const prep = parseMetaJson(r.stdout);
    expect(prep.brief_hash).toMatch(/^[a-f0-9]{64}$/);

    r = await spawnMeta(["status", "--json"], { root });
    expect(r.exitCode).toBe(0);
    const st = parseMetaJson(r.stdout);
    expect(st).toHaveProperty("open_waves");
    expect(Array.isArray(st.open_waves)).toBe(true);
  });

  it("MS-CLI-3: cwd≠root with only --root → same exit as cwd=root", async () => {
    const { root } = await seedMetaBoard({ openWave: true, waveId: "w001" });
    const otherCwd = mkdtempSync(join(tmpdir(), "ms-other-cwd-"));

    const a = await spawnMeta(["status", "--json"], { root, cwd: root });
    const b = await spawnMeta(["status", "--json"], { root, cwd: otherCwd });
    expect(b.exitCode).toBe(a.exitCode);
    expect(a.exitCode).toBe(0);
    expect(parseMetaJson(a.stdout).open_waves).toEqual(
      parseMetaJson(b.stdout).open_waves,
    );
  });

  it("MS-CLI-4: open without freeze → HOMER_UNFROZEN exit 4", async () => {
    const root = tempMetaRoot();
    // no seedHomerCurrent → unfrozen
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });

    const r = await spawnMeta(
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
  });

  it("MS-CLI-5: status not initialized → NOT_INITIALIZED exit 3", async () => {
    const root = tempMetaRoot();
    const r = await spawnMeta(["status", "--json"], { root });
    expect(r.exitCode).toBe(3);
    expect(parseMetaJson(r.stdout).code).toBe("NOT_INITIALIZED");
  });

  it("MS-CLI-6: validate after brief tamper → VALIDATE_FAILED non-0", async () => {
    const { root, briefId } = await seedMetaBoard({
      openWave: true,
      waveId: "w001",
      briefId: "b1",
    });
    const b = readBrief(root, briefId)!;
    await atomicWriteJson(join(root, ".homer-meta", "briefs", `${briefId}.json`), {
      ...b,
      d1_decomposition_hints: ["tampered-for-ms-cli-6"],
      // leave brief_hash stale
    });

    const r = await spawnMeta(["validate", "--json"], { root });
    expect(r.exitCode).not.toBe(0);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("VALIDATE_FAILED");
  });

  it("MS-CLI-7: record-outcome bad from-cli-json → HOMER_CLI_JSON_INVALID exit 2", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "completed",
      openWave: true,
      waveId: "w001",
    });

    const r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c1",
        "--wave",
        "w001",
        "--from-cli-json",
        "not-valid-json{{{",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(2);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("HOMER_CLI_JSON_INVALID");
  });

  it("MS-CLI: active claim without gate-result → USAGE exit 2", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c-active",
      claimStatus: "active",
      openWave: true,
      waveId: "w001",
    });

    const r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c-active",
        "--wave",
        "w001",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(2);
    expect(parseMetaJson(r.stdout).code).toBe("USAGE");
  });

  it("MS-CLI: wave set-claims happy + closed → 4", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      openWave: true,
      waveId: "w001",
    });

    let r = await spawnMeta(
      [
        "wave",
        "set-claims",
        "--id",
        "w001",
        "--claims",
        "c1,c2",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(0);
    const set = parseMetaJson(r.stdout);
    expect(set.planned_claims).toEqual(["c1", "c2"]);

    r = await spawnMeta(
      [
        "wave",
        "set-claims",
        "--id",
        "w001",
        "--claims",
        "c3",
        "--merge",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(0);
    expect(parseMetaJson(r.stdout).planned_claims).toEqual(
      expect.arrayContaining(["c1", "c2", "c3"]),
    );

    await closeWave({ root, waveId: "w001" });
    r = await spawnMeta(
      [
        "wave",
        "set-claims",
        "--id",
        "w001",
        "--claims",
        "c9",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(4);
    expect(parseMetaJson(r.stdout).code).toBe("WAVE_NOT_OPEN");
  });

  it("MS-CLI: double close via spawn → second exit 4 WAVE_NOT_OPEN", async () => {
    const { root } = await seedMetaBoard({
      openWave: true,
      waveId: "w001",
    });
    const a = await spawnMeta(
      ["wave", "close", "--id", "w001", "--json"],
      { root },
    );
    expect(a.exitCode).toBe(0);
    const b = await spawnMeta(
      ["wave", "close", "--id", "w001", "--json"],
      { root },
    );
    expect(b.exitCode).toBe(4);
    expect(parseMetaJson(b.stdout).code).toBe("WAVE_NOT_OPEN");
  });

  it("MS-CLI: record-event on closed wave → exit 4", async () => {
    const { root } = await seedMetaBoard({ openWave: true, waveId: "w001" });
    await closeWave({ root, waveId: "w001" });
    const r = await spawnMeta(
      [
        "record-event",
        "--wave",
        "w001",
        "--kind",
        "other",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(4);
    expect(parseMetaJson(r.stdout).code).toBe("WAVE_NOT_OPEN");
  });

  it("MS-CLI: wave show missing → exit 1 WAVE_NOT_FOUND", async () => {
    const { root } = await seedMetaBoard({ openWave: false });
    const r = await spawnMeta(
      ["wave", "show", "--id", "nope", "--json"],
      { root },
    );
    expect(r.exitCode).toBe(1);
    expect(parseMetaJson(r.stdout).code).toBe("WAVE_NOT_FOUND");
  });

  it("MS-CLI: stats rebuild / prepare not init → exit 3", async () => {
    const root = tempMetaRoot();
    const r = await spawnMeta(["stats", "rebuild", "--json"], { root });
    expect(r.exitCode).toBe(3);
    expect(parseMetaJson(r.stdout).code).toBe("NOT_INITIALIZED");
  });

  it("MS-CLI: brief show missing → exit 1 BRIEF_MISSING", async () => {
    const { root } = await seedMetaBoard({ openWave: false });
    const r = await spawnMeta(
      ["brief", "show", "--id", "no-such-brief", "--json"],
      { root },
    );
    expect(r.exitCode).toBe(1);
    expect(parseMetaJson(r.stdout).code).toBe("BRIEF_MISSING");
  });

  it("MS-CLI: from-cli-json missing code field → HOMER_CLI_JSON_INVALID", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "active",
      openWave: true,
      waveId: "w001",
    });
    const bad = join(root, "bad-cli.json");
    writeFileSync(bad, JSON.stringify({ ok: false, message: "no code" }));

    const r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c1",
        "--wave",
        "w001",
        "--from-cli-json",
        bad,
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(2);
    expect(parseMetaJson(r.stdout).code).toBe("HOMER_CLI_JSON_INVALID");
  });

  it("MS-CLI: parity runMetaCli vs spawn on ≥5 sad paths", async () => {
    // 1) NOT_INITIALIZED status
    {
      const r1 = tempMetaRoot();
      const r2 = tempMetaRoot();
      const inP = await captureRunMeta([
        "status",
        "--root",
        r1,
        "--json",
      ]);
      const sp = await spawnMeta(["status", "--json"], { root: r2 });
      expect(sp.exitCode).toBe(inP.code);
      expect(sp.exitCode).toBe(3);
      expect(parseMetaJson(inP.stdout).code).toBe(
        parseMetaJson(sp.stdout).code,
      );
      expect(parseMetaJson(sp.stdout).code).toBe("NOT_INITIALIZED");
    }

    // 2) HOMER_UNFROZEN open
    {
      const mk = async () => {
        const root = tempMetaRoot();
        await initMeta({ root });
        await prepareBrief({ root, briefId: "b1" });
        return root;
      };
      const a = await mk();
      const b = await mk();
      const argv = [
        "wave",
        "open",
        "--id",
        "w001",
        "--brief-id",
        "b1",
        "--json",
        "--root",
        a,
      ];
      const inP = await captureRunMeta(argv);
      const sp = await spawnMeta(
        ["wave", "open", "--id", "w001", "--brief-id", "b1", "--json"],
        { root: b },
      );
      expect(sp.exitCode).toBe(inP.code);
      expect(sp.exitCode).toBe(4);
      expect(parseMetaJson(inP.stdout).code).toBe("HOMER_UNFROZEN");
      expect(parseMetaJson(sp.stdout).code).toBe("HOMER_UNFROZEN");
    }

    // 3) WAVE_NOT_OPEN double close
    {
      const setup = async () => {
        const { root } = await seedMetaBoard({
          openWave: true,
          waveId: "w001",
        });
        await closeWave({ root, waveId: "w001" });
        return root;
      };
      const a = await setup();
      const b = await setup();
      const inP = await captureRunMeta([
        "wave",
        "close",
        "--id",
        "w001",
        "--json",
        "--root",
        a,
      ]);
      const sp = await spawnMeta(
        ["wave", "close", "--id", "w001", "--json"],
        { root: b },
      );
      expect(sp.exitCode).toBe(inP.code);
      expect(sp.exitCode).toBe(4);
      expect(parseMetaJson(sp.stdout).code).toBe("WAVE_NOT_OPEN");
    }

    // 4) HOMER_CLI_JSON_INVALID
    {
      const setup = async () =>
        (
          await seedMetaBoard({
            claimId: "c1",
            openWave: true,
            waveId: "w001",
          })
        ).root;
      const a = await setup();
      const b = await setup();
      const inP = await captureRunMeta([
        "record-outcome",
        "--claim",
        "c1",
        "--wave",
        "w001",
        "--from-cli-json",
        "{bad",
        "--json",
        "--root",
        a,
      ]);
      const sp = await spawnMeta(
        [
          "record-outcome",
          "--claim",
          "c1",
          "--wave",
          "w001",
          "--from-cli-json",
          "{bad",
          "--json",
        ],
        { root: b },
      );
      expect(sp.exitCode).toBe(inP.code);
      expect(sp.exitCode).toBe(2);
      expect(parseMetaJson(sp.stdout).code).toBe("HOMER_CLI_JSON_INVALID");
    }

    // 5) WAVE_NOT_FOUND show
    {
      const a = (await seedMetaBoard({ openWave: false })).root;
      const b = (await seedMetaBoard({ openWave: false })).root;
      const inP = await captureRunMeta([
        "wave",
        "show",
        "--id",
        "ghost",
        "--json",
        "--root",
        a,
      ]);
      const sp = await spawnMeta(
        ["wave", "show", "--id", "ghost", "--json"],
        { root: b },
      );
      expect(sp.exitCode).toBe(inP.code);
      expect(sp.exitCode).toBe(1);
      expect(parseMetaJson(sp.stdout).code).toBe("WAVE_NOT_FOUND");
    }
  });

  it("MS-CLI: happy path validate + set-claims domain parity", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      openWave: true,
      waveId: "w001",
    });
    const w = await setWaveClaims({
      root,
      waveId: "w001",
      claims: ["c1", "extra"],
      merge: true,
    });
    expect(w.planned_claims).toEqual(expect.arrayContaining(["c1", "extra"]));

    const r = await spawnMeta(["validate", "--json"], { root });
    expect(r.exitCode).toBe(0);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(true);
  });
});
