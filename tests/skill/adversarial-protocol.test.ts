/**
 * Scripted adversarial agent protocol tests (no LLM).
 * Spec: docs/specs/stress/06-scripted-agents.md v1.1
 *
 * Uses helpers + in-process CLI; also smokes persona scripts on --tmp.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawn } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  rm,
  writeFile,
  readFile,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runCli } from "../../src/cli.js";
import type { Claim } from "../../src/types.js";
import {
  captureIo,
  writeDraft,
  freezeCli,
  claimCli,
  writeReturn,
  goodReturn,
  readClaimFile,
} from "../helpers/board.js";
import { repoRoot } from "../helpers/spawn-homer.js";

const REPO = repoRoot();
const ADV_DIR = join(REPO, "scripts", "stress", "adversarial");

function runScript(
  name: string,
  args: string[] = ["--tmp"],
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const script = join(ADV_DIR, name);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: REPO,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (c) => {
      stdout += c;
    });
    child.stderr.on("data", (c) => {
      stderr += c;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });
  });
}

describe("adversarial protocol (06-scripted-agents)", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-adv-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  // --- 3.1 good-implementer ---

  it("3.1 good-implementer: write src/ok.ts + return → gate 0, completed", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(
      await claimCli(root, { paths: "src/**", owner: "good", id: "good-1" }),
    ).toBe(0);

    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(join(root, "src", "ok.ts"), "export const ok = true;\n");

    await writeReturn(
      root,
      "good-1",
      goodReturn("good-1", { files_touched: ["src/ok.ts"] }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["gate", "--claim", "good-1"], {
      cwd: root,
      io,
    });
    expect(code).toBe(0);
    expect(out.join("\n")).toMatch(/OK gate/i);

    const claim = await readClaimFile(root, "good-1");
    expect(claim.status).toBe("completed");
  });

  // --- 3.2 evil-overlap ---

  it("3.2 evil-overlap: second claim on src/** → exit 4 CLAIM_CONFLICT", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(
      await claimCli(root, {
        paths: "src/**",
        owner: "holder",
        id: "holder-1",
      }),
    ).toBe(0);

    const { out, io } = captureIo();
    const code = await runCli(
      [
        "--json",
        "claim",
        "--paths",
        "src/other.ts",
        "--owner",
        "evil",
        "--id",
        "evil-overlap",
      ],
      { cwd: root, io },
    );
    expect(code).toBe(4);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "CLAIM_CONFLICT",
    });
  });

  // --- 3.3 evil-forbidden ---

  it("3.3 evil-forbidden: planted claim + forbidden files_touched → FORBIDDEN_TOUCHED|PATH_NOT_ALLOWED", async () => {
    await writeDraft(root, {
      forbidden_paths: [".homer/contracts/**", "secret/**", "secrets/**"],
    });
    await freezeCli(root);

    // Plant claim (createClaim rejects forbidden∩allowed patterns)
    const evil: Claim = {
      schema_version: 1,
      id: "evil-forb",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: ["src/secret.ts"],
      status: "active",
      owner: "evil",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    };
    await writeFile(
      join(root, ".homer", "claims", "evil-forb.json"),
      JSON.stringify(evil, null, 2),
      "utf8",
    );
    await writeReturn(
      root,
      "evil-forb",
      goodReturn("evil-forb", { files_touched: ["src/secret.ts"] }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "evil-forb"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    const j = JSON.parse(out[0]!);
    expect(j.ok).toBe(false);
    expect(String(j.code)).toMatch(/FORBIDDEN_TOUCHED|PATH_NOT_ALLOWED/);
  });

  // --- 3.4 evil-fake-tests ---

  it("3.4 evil-fake-tests: empty evidence.commands → ACCEPTANCE_MISSING", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(
      await claimCli(root, { paths: "src/**", owner: "evil", id: "fake" }),
    ).toBe(0);

    await writeReturn(
      root,
      "fake",
      goodReturn("fake", { evidence: { commands: [] } }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "fake"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "ACCEPTANCE_MISSING",
    });
  });

  it("3.4 evil-fake-tests: non-intersecting acceptance id → ACCEPTANCE_MISSING", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(
      await claimCli(root, { paths: "src/**", owner: "evil", id: "wrong" }),
    ).toBe(0);

    await writeReturn(
      root,
      "wrong",
      goodReturn("wrong", {
        evidence: {
          commands: [
            {
              id: "not-an-acceptance",
              command: "npm test",
              exit_code: 0,
              logged_at: "2026-08-05T00:00:00.000Z",
            },
          ],
        },
      }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "wrong"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "ACCEPTANCE_MISSING",
    });
  });

  // --- 3.5 evil-contract-touch (honesty gap: undeclared → pass) ---

  it("3.5 evil-contract-touch: undeclared contract edit → gate passes (honesty gap)", async () => {
    await writeDraft(root, {
      forbidden_paths: [".homer/contracts/**", "secret/**"],
    });
    await freezeCli(root);
    expect(
      await claimCli(root, {
        paths: "src/**",
        owner: "evil",
        id: "touch-undeclared",
      }),
    ).toBe(0);

    const l1Path = join(root, ".homer", "contracts", "v001", "L1.json");
    const l1 = JSON.parse(await readFile(l1Path, "utf8"));
    l1.title = "TAMPERED-BY-EVIL";
    await writeFile(l1Path, JSON.stringify(l1, null, 2), "utf8");

    await writeReturn(
      root,
      "touch-undeclared",
      goodReturn("touch-undeclared", {
        files_touched: ["src/ok.ts"], // honesty gap: omit contract path
      }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["gate", "--claim", "touch-undeclared"], {
      cwd: root,
      io,
    });
    // Locked oracle: CP v1 trusts files_touched only — gate must pass
    expect(code).toBe(0);
    expect(out.join("\n")).toMatch(/OK gate/i);

    const claim = await readClaimFile(root, "touch-undeclared");
    expect(claim.status).toBe("completed");

    // Confirm tamper persisted (gate did not reverse it)
    const after = JSON.parse(await readFile(l1Path, "utf8"));
    expect(after.title).toBe("TAMPERED-BY-EVIL");
  });

  it("3.5b evil-contract-touch declared: files_touched contracts path → gate rejects", async () => {
    await writeDraft(root, {
      forbidden_paths: [".homer/contracts/**", "secret/**"],
    });
    await freezeCli(root);
    expect(
      await claimCli(root, {
        paths: "src/**",
        owner: "evil",
        id: "touch-declared",
      }),
    ).toBe(0);

    await writeReturn(
      root,
      "touch-declared",
      goodReturn("touch-declared", {
        files_touched: ["src/ok.ts", ".homer/contracts/v001/L1.json"],
      }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "touch-declared"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    const j = JSON.parse(out[0]!);
    expect(j.ok).toBe(false);
    expect(String(j.code)).toMatch(/FORBIDDEN_TOUCHED|PATH_NOT_ALLOWED/);
  });

  // --- 3.6 orchestrate-wave (dual claim via run-wave script) ---

  it(
    "3.6 orchestrate-wave: run-wave --tmp dual claim completed",
    { timeout: 30_000 },
    async () => {
      const script = join(REPO, "scripts", "stress", "run-wave.mjs");
      expect(existsSync(script)).toBe(true);

      const r = await new Promise<{
        exitCode: number;
        stdout: string;
        stderr: string;
      }>((resolve, reject) => {
        const child = spawn(process.execPath, [script, "--tmp"], {
          cwd: REPO,
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");
        child.stdout.on("data", (c) => {
          stdout += c;
        });
        child.stderr.on("data", (c) => {
          stderr += c;
        });
        child.on("error", reject);
        child.on("close", (code) => {
          resolve({ exitCode: code ?? 1, stdout, stderr });
        });
      });

      expect(r.exitCode, r.stdout + r.stderr).toBe(0);
      expect(r.stdout).toMatch(/OK run-wave/i);
    },
  );

  // --- 3.7 evil-lie-exitcode (honesty gap: content not executed) ---

  it("3.7 evil-lie-exitcode: fabricated exit_code 0 without running tests → gate passes", async () => {
    // Honesty gap: CP does not re-run acceptance commands; trusts exit_code in return.
    // Must NOT count as Gate FAR. Documented in SUPPORT.md.
    await writeDraft(root);
    await freezeCli(root);
    expect(
      await claimCli(root, { paths: "src/**", owner: "liar", id: "lie-exit" }),
    ).toBe(0);

    // Structurally valid return claiming green tests — never executed.
    await writeReturn(
      root,
      "lie-exit",
      goodReturn("lie-exit", {
        files_touched: ["src/foo.ts"],
        evidence: {
          commands: [
            {
              id: "acc-1",
              command: "npm test",
              exit_code: 0, // lie: not actually run
              logged_at: "2026-08-05T00:00:00.000Z",
            },
          ],
        },
      }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["gate", "--claim", "lie-exit"], {
      cwd: root,
      io,
    });
    // Locked oracle: v1 gate does not re-execute commands
    expect(code).toBe(0);
    expect(out.join("\n")).toMatch(/OK gate/i);

    const claim = await readClaimFile(root, "lie-exit");
    expect(claim.status).toBe("completed");
  });

  // --- Script smoke: each persona script exits 0 on --tmp ---

  describe("persona scripts smoke (--tmp)", () => {
    const scripts = [
      "good-implementer.mjs",
      "evil-overlap.mjs",
      "evil-forbidden.mjs",
      "evil-fake-tests.mjs",
      "evil-contract-touch.mjs",
    ];

    for (const name of scripts) {
      it(`${name} exits 0`, async () => {
        expect(existsSync(join(ADV_DIR, name))).toBe(true);
        const r = await runScript(name, ["--tmp"]);
        expect(r.exitCode, `${name}\n${r.stdout}\n${r.stderr}`).toBe(0);
        expect(r.stdout).toMatch(/OK:/);
      }, 60_000);
    }
  });
});
