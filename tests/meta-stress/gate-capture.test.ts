/**
 * Suite MS — Gate fail capture.
 * Spec: docs/specs/meta/stress/07-gate-capture.md v1.0
 *
 * Homer does not persist gate failures; meta learns via --from-cli-json / error-code.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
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
import { seedMetaBoard } from "../helpers/meta-board.js";
import {
  parseMetaJson,
  spawnMeta,
} from "../helpers/spawn-homer-meta.js";
import { parseJsonLine, spawnHomer } from "../helpers/spawn-homer.js";
import { recordOutcome } from "../../src/meta/outcome.js";
import { readOutcome } from "../../src/meta/board.js";

const roots: string[] = [];

afterEach(async () => {
  while (roots.length) {
    const r = roots.pop()!;
    try {
      await rm(r, { recursive: true, force: true });
    } catch {
      /* temp left for OS */
    }
  }
});

function track(root: string): string {
  roots.push(root);
  return root;
}

function contractSnapshot(root: string): { mtimeMs: number; content: string } | null {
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

describe("MS-GATE gate-capture", () => {
  it(
    "MS-GATE-1: gate fail JSON → record-outcome --from-cli-json (spawn + domain)",
    { timeout: 20_000 },
    async () => {
    const root = track(await mkdtemp(join(tmpdir(), "ms-gate1-")));
    await writeDraft(root, undefined, { useGreenWave: true });
    await freezeCli(root);
    expect(
      await claimCli(root, { paths: "src/**", owner: "ms", id: "fail1" }),
    ).toBe(0);
    await writeReturn(
      root,
      "fail1",
      greenWaveReturn("fail1", ["src/x.ts"], {
        evidence: {
          commands: [
            {
              id: "acc-all",
              command: "echo ok",
              exit_code: 1,
              logged_at: "2026-08-05T00:00:00.000Z",
            },
          ],
        },
      }),
    );

    const gate = await spawnHomer(["--json", "gate", "--claim", "fail1"], {
      root,
    });
    expect(gate.exitCode).not.toBe(0);
    const gateJson = parseJsonLine(gate.stdout);
    expect(gateJson).toMatchObject({ ok: false });
    expect(String(gateJson?.code)).toMatch(/ACCEPTANCE_/);
    // Product: failed gate must not force claim.status=failed
    const claimAfter = JSON.parse(
      readFileSync(join(root, ".homer", "claims", "fail1.json"), "utf8"),
    ) as { status: string };
    expect(claimAfter.status).toBe("active");

    const gateFile = join(root, "gate-fail.json");
    writeFileSync(gateFile, JSON.stringify(gateJson), "utf8");

    const beforeContracts = contractSnapshot(root)!;

    let r = await spawnMeta(["init", "--json"], { root });
    expect(r.exitCode).toBe(0);
    r = await spawnMeta(["prepare", "--id", "b1", "--json"], { root });
    expect(r.exitCode).toBe(0);
    r = await spawnMeta(
      [
        "wave",
        "open",
        "--id",
        "w001",
        "--brief-id",
        "b1",
        "--claims",
        "fail1",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(0);

    r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "fail1",
        "--wave",
        "w001",
        "--gate-result",
        "failed",
        "--from-cli-json",
        gateFile,
        "--recovery-action",
        "retry_same_claim",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(0);
    const rec = parseMetaJson(r.stdout);
    expect(rec.ok).toBe(true);

    const outcome = readOutcome(root, "fail1");
    expect(outcome).not.toBeNull();
    expect(outcome!.gate_result).toBe("failed");
    expect(outcome!.error_code).toBe(gateJson!.code);
    expect(outcome!.failure_class).toBe("acceptance");
    expect(outcome!.source).toBe("from_cli_json");
    expect(outcome!.recovery_action).toBe("retry_same_claim");

    // Domain path also accepts inline JSON string (Meta-C parity)
    const domain = await seedMetaBoard({
      claimId: "c-dom",
      claimStatus: "active",
      openWave: true,
      waveId: "w-dom",
    });
    track(domain.root);
    const domainOut = await recordOutcome({
      root: domain.root,
      claimId: "c-dom",
      waveId: domain.waveId!,
      gateResult: "failed",
      fromCliJson: JSON.stringify({
        ok: false,
        code: "ACCEPTANCE_FAILED",
        message: "domain path",
      }),
      recoveryAction: "retry_same_claim",
    });
    expect(domainOut.error_code).toBe("ACCEPTANCE_FAILED");
    expect(domainOut.failure_class).toBe("acceptance");

    assertContractsUntouched(root, beforeContracts);
  });

  it("MS-GATE-2: from-cli-json illegal JSON → HOMER_CLI_JSON_INVALID exit 2", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c2",
      claimStatus: "active",
      openWave: true,
    });
    track(root);
    const before = contractSnapshot(root);
    const r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c2",
        "--wave",
        waveId!,
        "--from-cli-json",
        "not-valid-json{",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(2);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("HOMER_CLI_JSON_INVALID");
    assertContractsUntouched(root, before);
  });

  it("MS-GATE-3: from-cli-json missing code → HOMER_CLI_JSON_INVALID exit 2", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c3",
      claimStatus: "active",
      openWave: true,
    });
    track(root);
    const before = contractSnapshot(root);
    const r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c3",
        "--wave",
        waveId!,
        "--from-cli-json",
        JSON.stringify({ ok: false, message: "no code field" }),
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(2);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("HOMER_CLI_JSON_INVALID");
    assertContractsUntouched(root, before);
  });

  it("MS-GATE-4: active claim without gate-result / json → USAGE exit 2", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c4",
      claimStatus: "active",
      openWave: true,
    });
    track(root);
    const before = contractSnapshot(root);
    const r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c4",
        "--wave",
        waveId!,
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(2);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("USAGE");
    assertContractsUntouched(root, before);
  });

  it("MS-GATE-5: failed without error-code / json → USAGE exit 2", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c5",
      claimStatus: "active",
      openWave: true,
    });
    track(root);
    const before = contractSnapshot(root);
    const r = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c5",
        "--wave",
        waveId!,
        "--gate-result",
        "failed",
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(2);
    const j = parseMetaJson(r.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("USAGE");
    assertContractsUntouched(root, before);
  });
});
