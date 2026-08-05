/**
 * Process-level CLI harness tests (spawn real node bin/homer.js).
 * Spec: docs/specs/stress/03-cli-process.md v1.1
 */
import { describe, it, expect } from "vitest";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runCli } from "../../src/cli.js";
import { loadBoardFixture } from "../helpers/load-fixture.js";
import { spawnHomer, parseJsonLine } from "../helpers/spawn-homer.js";
import {
  captureIo,
  writeDraft,
  freezeCli,
  claimCli,
  writeReturn,
  greenWaveReturn,
} from "../helpers/board.js";

describe("process CLI harness (spawnHomer)", () => {
  it("version exits 0 via subprocess", async () => {
    const root = await mkdtemp(join(tmpdir(), "homer-proc-ver-"));
    try {
      await mkdir(join(root, ".homer"), { recursive: true });
      const r = await spawnHomer(["version"], { root });
      expect(r.exitCode).toBe(0);
      expect(r.stdout + r.stderr).toMatch(/\d+\.\d+\.\d+/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("status unfrozen: exit 0 and reports UNFROZEN (cwd !== root)", async () => {
    const { root, cleanup } = loadBoardFixture("evil-unfrozen");
    const otherCwd = await mkdtemp(join(tmpdir(), "homer-other-cwd-"));
    try {
      const r = await spawnHomer(["status"], { root, cwd: otherCwd });
      expect(r.exitCode).toBe(0);
      expect(r.stdout).toMatch(/UNFROZEN/i);
    } finally {
      cleanup();
      await rm(otherCwd, { recursive: true, force: true });
    }
  });

  it("claim unfrozen: exit 4 UNFROZEN via spawn", async () => {
    const { root, cleanup } = loadBoardFixture("evil-unfrozen");
    try {
      const r = await spawnHomer(
        [
          "--json",
          "claim",
          "--paths",
          "src/**",
          "--owner",
          "evil",
          "--id",
          "u1",
        ],
        { root },
      );
      expect(r.exitCode).toBe(4);
      const j = parseJsonLine(r.stdout);
      expect(j).toMatchObject({ ok: false, code: "UNFROZEN" });
    } finally {
      cleanup();
    }
  });

  it("claim overlap via loadBoardFixture evil-overlap-claim", async () => {
    const { root, manifest, cleanup } = loadBoardFixture("evil-overlap-claim");
    try {
      expect(manifest.id).toBe("evil-overlap-claim");
      const paths =
        (manifest.expect?.second_claim_paths as string[] | undefined)?.[0] ??
        "src/foo.ts";

      const r = await spawnHomer(
        [
          "--json",
          "claim",
          "--paths",
          paths,
          "--owner",
          "b",
          "--id",
          "c2",
        ],
        { root },
      );
      expect(r.exitCode).toBe(manifest.expect?.exit_code ?? 4);
      const j = parseJsonLine(r.stdout);
      expect(j).toMatchObject({
        ok: false,
        code: manifest.expect?.error_code ?? "CLAIM_CONFLICT",
      });
    } finally {
      cleanup();
    }
  });

  it("gate missing evidence / empty acceptance: evil-fake-tests", async () => {
    const { root, manifest, cleanup } = loadBoardFixture("evil-fake-tests");
    try {
      const claimId = (manifest.expect?.gate_claim as string) ?? "fake";
      const r = await spawnHomer(["--json", "gate", "--claim", claimId], {
        root,
      });
      expect(r.exitCode).toBe(1);
      const j = parseJsonLine(r.stdout);
      expect(j?.ok).toBe(false);
      expect(String(j?.code)).toMatch(/EVIDENCE_|ACCEPTANCE_/);
    } finally {
      cleanup();
    }
  });

  it("gate green via helpers + spawn (acc-all)", async () => {
    const root = await mkdtemp(join(tmpdir(), "homer-proc-green-"));
    try {
      await writeDraft(root, undefined, { useGreenWave: true });
      await freezeCli(root);
      expect(
        await claimCli(root, { paths: "src/**", owner: "a", id: "ok" }),
      ).toBe(0);
      await writeReturn(root, "ok", greenWaveReturn("ok", ["src/foo.ts"]));

      const r = await spawnHomer(["gate", "--claim", "ok"], { root });
      expect(r.exitCode).toBe(0);
      expect(r.stdout).toMatch(/OK gate|ok/i);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("init hosts via spawn on empty temp root", async () => {
    const root = await mkdtemp(join(tmpdir(), "homer-proc-init-"));
    try {
      const r = await spawnHomer(["init", "--hosts", "grok,kimi"], { root });
      expect(r.exitCode).toBe(0);
      expect(
        existsSync(
          join(root, ".agents", "skills", "homer-orchestrate", "SKILL.md"),
        ),
      ).toBe(true);
      expect(
        existsSync(
          join(root, ".kimi", "skills", "homer-implementer", "SKILL.md"),
        ),
      ).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("parity: runCli exitCode === spawnHomer for claim conflict", async () => {
    const f1 = loadBoardFixture("evil-overlap-claim");
    const f2 = loadBoardFixture("evil-overlap-claim");
    try {
      const argv = [
        "--json",
        "claim",
        "--paths",
        "src/foo.ts",
        "--owner",
        "b",
        "--id",
        "c2",
      ];

      const { out, io } = captureIo();
      const inProc = await runCli(argv, { cwd: f1.root, io });
      const proc = await spawnHomer(argv, { root: f2.root });

      expect(proc.exitCode).toBe(inProc);
      expect(inProc).toBe(4);

      const inJson = JSON.parse(out[0]!);
      const spJson = parseJsonLine(proc.stdout);
      expect(inJson.code).toBe(spJson?.code);
      expect(spJson?.code).toBe("CLAIM_CONFLICT");
    } finally {
      f1.cleanup();
      f2.cleanup();
    }
  });

  it("parity: version exit codes match", async () => {
    const root = await mkdtemp(join(tmpdir(), "homer-parity-ver-"));
    try {
      await mkdir(join(root, ".homer"), { recursive: true });
      const { io } = captureIo();
      const inProc = await runCli(["version"], { cwd: root, io });
      const proc = await spawnHomer(["version"], { root });
      expect(proc.exitCode).toBe(inProc);
      expect(inProc).toBe(0);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("parity: gate fail on evil-fake-tests matches", async () => {
    const f1 = loadBoardFixture("evil-fake-tests");
    const f2 = loadBoardFixture("evil-fake-tests");
    try {
      const argv = ["--json", "gate", "--claim", "fake"];
      const { out, io } = captureIo();
      const inProc = await runCli(argv, { cwd: f1.root, io });
      const proc = await spawnHomer(argv, { root: f2.root });

      expect(proc.exitCode).toBe(inProc);
      expect(inProc).toBe(1);
      expect(JSON.parse(out[0]!).code).toBe(parseJsonLine(proc.stdout)?.code);
    } finally {
      f1.cleanup();
      f2.cleanup();
    }
  });

  it("corrupt-claim-json: status does not crash", async () => {
    const { root, cleanup } = loadBoardFixture("corrupt-claim-json");
    try {
      const r = await spawnHomer(["status"], { root });
      expect(r.exitCode).toBe(0);
    } finally {
      cleanup();
    }
  });
});
