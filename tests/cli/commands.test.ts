import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import { runCli } from "../../src/cli.js";
import type { L1, ReturnPacket } from "../../src/types.js";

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
    title: "Test",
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
  await writeFile(join(d, "L0.md"), GOOD_L0, "utf8");
  await writeFile(
    join(d, "L1.json"),
    JSON.stringify(makeL1(l1), null, 2),
    "utf8",
  );
}

describe("cli commands integration", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-cli-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("init creates .homer skeleton", async () => {
    const { out, io } = captureIo();
    const code = await runCli(["init"], { cwd: root, io });
    expect(code).toBe(0);
    expect(existsSync(join(root, ".homer", "claims"))).toBe(true);
    expect(existsSync(join(root, ".homer", "contracts", "_draft", "L0.md"))).toBe(
      true,
    );
    expect(out.join("\n")).toMatch(/OK init/);
  });

  it("status without init → exit 3 NOT_INITIALIZED", async () => {
    const { out, err, io } = captureIo();
    const code = await runCli(["status"], { cwd: root, io });
    expect(code).toBe(3);
    expect(err.join("\n") + out.join("\n")).toMatch(/NOT_INITIALIZED/);
  });

  it("status --json without init has stable code field", async () => {
    const { out, io } = captureIo();
    const code = await runCli(["--json", "status"], { cwd: root, io });
    expect(code).toBe(3);
    const payload = JSON.parse(out[0]!);
    expect(payload).toMatchObject({ ok: false, code: "NOT_INITIALIZED" });
  });

  it("freeze → claim → status → release happy path", async () => {
    await writeDraft(root);

    {
      const { out, io } = captureIo();
      const code = await runCli(["freeze", "--approved-by", "alice"], {
        cwd: root,
        io,
      });
      expect(code).toBe(0);
      expect(out.join("\n")).toContain("OK freeze version=v001");
    }

    {
      const { out, io } = captureIo();
      const code = await runCli(
        ["claim", "--paths", "src/**", "--owner", "agent-a", "--id", "c1"],
        { cwd: root, io },
      );
      expect(code).toBe(0);
      expect(out.join("\n")).toContain("OK claim id=c1");
    }

    {
      const { out, io } = captureIo();
      const code = await runCli(["status"], { cwd: root, io });
      expect(code).toBe(0);
      const text = out.join("\n");
      expect(text).toContain("v001");
      expect(text).toContain("c1");
      expect(text).toContain("agent-a");
    }

    {
      const { out, io } = captureIo();
      const code = await runCli(["release", "c1"], { cwd: root, io });
      expect(code).toBe(0);
      expect(out.join("\n")).toContain("OK release id=c1 status=released");
    }
  });

  it("claim conflict → exit 4", async () => {
    await writeDraft(root);
    const { io: io0 } = captureIo();
    expect(await runCli(["freeze"], { cwd: root, io: io0 })).toBe(0);

    const { io: io1 } = captureIo();
    expect(
      await runCli(
        ["claim", "--paths", "src/**", "--owner", "a", "--id", "c1"],
        { cwd: root, io: io1 },
      ),
    ).toBe(0);

    const { out, err, io } = captureIo();
    const code = await runCli(
      ["--json", "claim", "--paths", "src/foo.ts", "--owner", "b", "--id", "c2"],
      { cwd: root, io },
    );
    expect(code).toBe(4);
    const payload = JSON.parse(out[0]!);
    expect(payload.ok).toBe(false);
    expect(payload.code).toBe("CLAIM_CONFLICT");
    expect(err).toEqual([]);
  });

  it("claim without freeze → exit 4 UNFROZEN", async () => {
    await mkdir(join(root, ".homer"), { recursive: true });
    const { out, io } = captureIo();
    const code = await runCli(
      ["--json", "claim", "--paths", "src/**", "--owner", "a"],
      { cwd: root, io },
    );
    expect(code).toBe(4);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "UNFROZEN",
    });
  });

  it("validate after freeze succeeds", async () => {
    await writeDraft(root);
    const { io: io0 } = captureIo();
    expect(await runCli(["freeze"], { cwd: root, io: io0 })).toBe(0);

    const { out, io } = captureIo();
    const code = await runCli(["validate"], { cwd: root, io });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("OK validate");
  });

  it("gate success marks claim completed", async () => {
    await writeDraft(root);
    const { io: io0 } = captureIo();
    expect(await runCli(["freeze"], { cwd: root, io: io0 })).toBe(0);
    const { io: io1 } = captureIo();
    expect(
      await runCli(
        ["claim", "--paths", "src/**", "--owner", "a", "--id", "g1"],
        { cwd: root, io: io1 },
      ),
    ).toBe(0);

    const ret: ReturnPacket = {
      schema_version: 1,
      claim_id: "g1",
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
    };
    await mkdir(join(root, ".homer", "evidence", "g1"), { recursive: true });
    await writeFile(
      join(root, ".homer", "evidence", "g1", "return.json"),
      JSON.stringify(ret, null, 2),
      "utf8",
    );

    const { out, io } = captureIo();
    const code = await runCli(["gate", "--claim", "g1"], { cwd: root, io });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("OK gate claim=g1");

    const claim = JSON.parse(
      await readFile(join(root, ".homer", "claims", "g1.json"), "utf8"),
    );
    expect(claim.status).toBe("completed");
  });

  it("gate failure → exit 1 with stable code", async () => {
    await writeDraft(root);
    const { io: io0 } = captureIo();
    expect(await runCli(["freeze"], { cwd: root, io: io0 })).toBe(0);
    const { io: io1 } = captureIo();
    expect(
      await runCli(
        ["claim", "--paths", "src/**", "--owner", "a", "--id", "g2"],
        { cwd: root, io: io1 },
      ),
    ).toBe(0);

    const { out, io } = captureIo();
    const code = await runCli(["--json", "gate", "--claim", "g2"], {
      cwd: root,
      io,
    });
    expect(code).toBe(1);
    expect(JSON.parse(out[0]!)).toMatchObject({
      ok: false,
      code: "EVIDENCE_MISSING",
    });
  });

  it("evidence init scaffolds return.json with exit_code 1 placeholders", async () => {
    await writeDraft(root);
    const { io: io0 } = captureIo();
    expect(await runCli(["freeze"], { cwd: root, io: io0 })).toBe(0);
    const { io: io1 } = captureIo();
    expect(
      await runCli(
        ["claim", "--paths", "src/**", "--owner", "a", "--id", "e1"],
        { cwd: root, io: io1 },
      ),
    ).toBe(0);

    const { out, io } = captureIo();
    const code = await runCli(["evidence", "init", "--claim", "e1"], {
      cwd: root,
      io,
    });
    expect(code).toBe(0);
    expect(out.join("\n")).toMatch(/OK evidence init/);

    const ret = JSON.parse(
      await readFile(
        join(root, ".homer", "evidence", "e1", "return.json"),
        "utf8",
      ),
    ) as ReturnPacket;
    expect(ret.claim_id).toBe("e1");
    expect(ret.contract_version).toBe("v001");
    expect(ret.evidence.commands).toEqual([
      expect.objectContaining({
        id: "acc-1",
        command: "npm test",
        exit_code: 1,
      }),
    ]);
    expect(ret.decisions).toEqual([]);
    expect(ret.open_questions).toEqual([]);
    expect(ret.files_touched).toEqual([]);

    // without --force, second init fails
    const { io: io2 } = captureIo();
    const code2 = await runCli(["evidence", "init", "--claim", "e1"], {
      cwd: root,
      io: io2,
    });
    expect(code2).toBe(1);
  });

  it("claim missing --owner → exit 2 usage", async () => {
    await writeDraft(root);
    const { io: io0 } = captureIo();
    expect(await runCli(["freeze"], { cwd: root, io: io0 })).toBe(0);

    const { io } = captureIo();
    const code = await runCli(["claim", "--paths", "src/**"], {
      cwd: root,
      io,
    });
    expect(code).toBe(2);
  });

  it("release --status failed", async () => {
    await writeDraft(root);
    const { io: a } = captureIo();
    expect(await runCli(["freeze"], { cwd: root, io: a })).toBe(0);
    const { io: b } = captureIo();
    expect(
      await runCli(
        ["claim", "--paths", "src/**", "--owner", "a", "--id", "r1"],
        { cwd: root, io: b },
      ),
    ).toBe(0);

    const { out, io } = captureIo();
    const code = await runCli(["release", "r1", "--status", "failed"], {
      cwd: root,
      io,
    });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("status=failed");
  });

  it("--root flag targets another directory", async () => {
    await writeDraft(root);
    const { io: a } = captureIo();
    expect(await runCli(["freeze"], { cwd: root, io: a })).toBe(0);

    const elsewhere = await mkdtemp(join(tmpdir(), "homer-cli-else-"));
    try {
      const { out, io } = captureIo();
      const code = await runCli(["--root", root, "status"], {
        cwd: elsewhere,
        io,
      });
      expect(code).toBe(0);
      expect(out.join("\n")).toContain("v001");
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });
});
