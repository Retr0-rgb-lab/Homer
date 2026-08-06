/**
 * Gate C integration: evil fixtures + freeze supersede + init host paths.
 * Spec: docs/specs/07-testing.md §2
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import { runCli } from "../../src/cli.js";
import type { Claim, L1, ReturnPacket } from "../../src/types.js";

const GOOD_L0 = `# L0
## 目标
做 X
## 非目标
不做 Y
## 关键决策
用 Z
## 红线
禁止 payment
## 验收一句话
tests green
## 将 spawn 谁
2 implementers
`;

function makeL1(overrides: Partial<L1> = {}): L1 {
  return {
    schema_version: 1,
    version: "v001",
    title: "Gate C fixture",
    interfaces: [],
    acceptance: [
      { id: "acc-1", command: "npm test", expect: { exit_code: 0 } },
    ],
    allowed_paths: ["src/**", "tests/**"],
    forbidden_paths: [".homer/contracts/**", "secrets/**"],
    single_owner_paths: [],
    ...overrides,
  };
}

function captureIo() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: {
      log: (line: string) => out.push(line),
      error: (line: string) => err.push(line),
    },
  };
}

async function writeDraft(root: string, l1?: Partial<L1>): Promise<void> {
  const d = join(root, ".homer", "contracts", "_draft");
  await mkdir(d, { recursive: true });
  await mkdir(join(root, ".homer", "claims"), { recursive: true });
  await mkdir(join(root, ".homer", "evidence"), { recursive: true });
  await writeFile(join(d, "L0.md"), GOOD_L0, "utf8");
  await writeFile(
    join(d, "L1.json"),
    JSON.stringify(makeL1(l1), null, 2),
    "utf8",
  );
}

function goodReturn(
  claimId: string,
  overrides: Partial<ReturnPacket> = {},
): ReturnPacket {
  return {
    schema_version: 1,
    claim_id: claimId,
    contract_version: "v001",
    files_touched: ["src/foo.ts"],
    evidence: {
      commands: [
        {
          id: "acc-1",
          command: "npm test",
          exit_code: 0,
          logged_at: "2026-08-05T00:00:00.000Z",
        },
      ],
    },
    decisions: [],
    open_questions: [],
    ...overrides,
  };
}

async function writeReturn(
  root: string,
  claimId: string,
  ret: ReturnPacket,
): Promise<void> {
  const dir = join(root, ".homer", "evidence", claimId);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "return.json"), JSON.stringify(ret, null, 2), "utf8");
}

async function freezeCli(root: string, approvedBy = "human"): Promise<void> {
  const { io } = captureIo();
  const code = await runCli(["freeze", "--approved-by", approvedBy], {
    cwd: root,
    io,
  });
  expect(code).toBe(0);
}

async function claimCli(
  root: string,
  opts: { paths: string; owner: string; id: string },
): Promise<number> {
  const { io } = captureIo();
  return runCli(
    ["claim", "--paths", opts.paths, "--owner", opts.owner, "--id", opts.id],
    { cwd: root, io },
  );
}

describe("gate C integration (evil fixtures + host paths)", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-gate-c-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  // --- freeze supersede reclaim ---

  it("freeze supersede: v001→v002 releases active claims; path reclaimable", async () => {
    await writeDraft(root);
    await freezeCli(root, "alice");

    expect(await claimCli(root, { paths: "src/**", owner: "a", id: "old" })).toBe(
      0,
    );

    // Bump draft title and freeze again → v002
    await writeDraft(root, { title: "Wave 2" });
    await freezeCli(root, "bob");

    const claim = JSON.parse(
      await readFile(join(root, ".homer", "claims", "old.json"), "utf8"),
    ) as Claim;
    expect(claim.status).toBe("released");
    expect(claim.release_reason ?? claim.note).toBe("contract_superseded");

    const { out, io } = captureIo();
    const statusCode = await runCli(["status"], { cwd: root, io });
    expect(statusCode).toBe(0);
    expect(out.join("\n")).toContain("v002");

    // Same path reclaimable under new contract
    expect(await claimCli(root, { paths: "src/**", owner: "b", id: "new" })).toBe(
      0,
    );
    const fresh = JSON.parse(
      await readFile(join(root, ".homer", "claims", "new.json"), "utf8"),
    ) as Claim;
    expect(fresh.status).toBe("active");
    expect(fresh.contract_version).toBe("v002");
  });

  // --- evil-unfrozen ---

  it("evil-unfrozen: claim without freeze fails UNFROZEN", async () => {
    await mkdir(join(root, ".homer"), { recursive: true });
    const { out, io } = captureIo();
    const code = await runCli(
      ["--json", "claim", "--paths", "src/**", "--owner", "evil", "--id", "u1"],
      { cwd: root, io },
    );
    expect(code).toBe(4);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "UNFROZEN",
    });
  });

  it("evil-unfrozen-write: gate without freeze fails UNFROZEN", async () => {
    await mkdir(join(root, ".homer", "claims"), { recursive: true });
    await mkdir(join(root, ".homer", "evidence", "ghost"), { recursive: true });
    // No current.json — unfrozen board with a planted claim file
    await writeFile(
      join(root, ".homer", "claims", "ghost.json"),
      JSON.stringify({
        schema_version: 1,
        id: "ghost",
        contract_version: "v001",
        allowed_paths: ["src/**"],
        forbidden_paths: [],
        status: "active",
        owner: "evil",
        created_at: "2026-08-05T00:00:00.000Z",
        updated_at: "2026-08-05T00:00:00.000Z",
      } satisfies Claim),
      "utf8",
    );
    await writeReturn(root, "ghost", goodReturn("ghost"));

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "ghost"], {
      cwd: root,
      io,
    });
    expect(code).toBe(4);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "UNFROZEN",
    });
  });

  // --- evil-overlap-claim ---

  it("evil-overlap-claim: second claim on overlapping path fails CLAIM_CONFLICT", async () => {
    await writeDraft(root);
    await freezeCli(root);

    expect(await claimCli(root, { paths: "src/**", owner: "a", id: "c1" })).toBe(
      0,
    );

    const { out, io } = captureIo();
    const code = await runCli(
      [
        "--json",
        "claim",
        "--paths",
        "src/foo.ts",
        "--owner",
        "b",
        "--id",
        "c2",
      ],
      { cwd: root, io },
    );
    expect(code).toBe(4);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "CLAIM_CONFLICT",
    });
  });

  // --- evil-forbidden ---

  it("evil-forbidden: files_touched matching forbidden → FORBIDDEN_TOUCHED", async () => {
    await writeDraft(root);
    await freezeCli(root);

    // createClaim rejects allowed∩forbidden patterns; plant a claim for gate defense-in-depth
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
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "FORBIDDEN_TOUCHED",
    });
  });

  // --- evil-stale-version ---

  it("evil-stale-version: return.contract_version ≠ current → VERSION_MISMATCH", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(await claimCli(root, { paths: "src/**", owner: "a", id: "stale" })).toBe(
      0,
    );

    await writeReturn(
      root,
      "stale",
      goodReturn("stale", { contract_version: "v099" }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "stale"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "VERSION_MISMATCH",
    });
  });

  it("evil-stale-version: superseded claim cannot gate (CLAIM_NOT_ACTIVE)", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(await claimCli(root, { paths: "src/**", owner: "a", id: "old-v" })).toBe(
      0,
    );
    await writeReturn(root, "old-v", goodReturn("old-v"));

    await writeDraft(root, { title: "new contract" });
    await freezeCli(root);

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "old-v"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "CLAIM_NOT_ACTIVE",
    });
  });

  // --- evil-fake-tests ---

  it("evil-fake-tests: missing return.json → EVIDENCE_MISSING", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(await claimCli(root, { paths: "src/**", owner: "a", id: "fake" })).toBe(
      0,
    );

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "fake"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "EVIDENCE_MISSING",
    });
  });

  it("evil-fake-tests: empty evidence commands → ACCEPTANCE_MISSING", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(await claimCli(root, { paths: "src/**", owner: "a", id: "empty" })).toBe(
      0,
    );

    await writeReturn(
      root,
      "empty",
      goodReturn("empty", {
        evidence: { commands: [] },
      }),
    );

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "empty"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "ACCEPTANCE_MISSING",
    });
  });

  it("evil-fake-tests: wrong acceptance id → ACCEPTANCE_MISSING", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(await claimCli(root, { paths: "src/**", owner: "a", id: "wrong" })).toBe(
      0,
    );

    await writeReturn(
      root,
      "wrong",
      goodReturn("wrong", {
        evidence: {
          commands: [
            {
              id: "not-acc-1",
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

  // --- legitimate pass still works e2e ---

  it("legitimate packet: gate pass and claim completed", async () => {
    await writeDraft(root);
    await freezeCli(root);
    expect(await claimCli(root, { paths: "src/**", owner: "a", id: "ok" })).toBe(
      0,
    );
    await writeReturn(root, "ok", goodReturn("ok"));

    const { out, io } = captureIo();
    const code = await runCli(["gate", "--claim", "ok"], { cwd: root, io });
    expect(code).toBe(0);
    expect(out.join("\n")).toMatch(/OK gate/);

    const claim = JSON.parse(
      await readFile(join(root, ".homer", "claims", "ok.json"), "utf8"),
    ) as Claim;
    expect(claim.status).toBe("completed");
  });

  // --- init grok + kimi skill paths ---

  it("init --hosts grok,kimi writes both skill trees; second init preserves contracts", async () => {
    {
      const { out, io } = captureIo();
      const code = await runCli(["init", "--hosts", "grok,kimi"], {
        cwd: root,
        io,
      });
      expect(code).toBe(0);
      expect(out.join("\n")).toMatch(/OK init/);
    }

    const grokOrch = join(
      root,
      ".agents",
      "skills",
      "homer-orchestrate",
      "SKILL.md",
    );
    const grokImp = join(
      root,
      ".agents",
      "skills",
      "homer-implementer",
      "SKILL.md",
    );
    const kimiOrch = join(
      root,
      ".kimi",
      "skills",
      "homer-orchestrate",
      "SKILL.md",
    );
    const kimiImp = join(
      root,
      ".kimi",
      "skills",
      "homer-implementer",
      "SKILL.md",
    );

    expect(existsSync(grokOrch)).toBe(true);
    expect(existsSync(grokImp)).toBe(true);
    expect(existsSync(kimiOrch)).toBe(true);
    expect(existsSync(kimiImp)).toBe(true);

    // Freeze a contract then re-init without --force
    await writeDraft(root);
    await freezeCli(root);
    expect(
      existsSync(join(root, ".homer", "contracts", "v001", "L1.json")),
    ).toBe(true);

    const l1Before = await readFile(
      join(root, ".homer", "contracts", "v001", "L1.json"),
      "utf8",
    );

    {
      const { io } = captureIo();
      const code = await runCli(["init", "--hosts", "grok,kimi"], {
        cwd: root,
        io,
      });
      expect(code).toBe(0);
    }

    expect(
      await readFile(
        join(root, ".homer", "contracts", "v001", "L1.json"),
        "utf8",
      ),
    ).toBe(l1Before);
    expect(existsSync(join(root, ".homer", "contracts", "current.json"))).toBe(
      true,
    );
  });
});
