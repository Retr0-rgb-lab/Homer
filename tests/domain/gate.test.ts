import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  draftDir,
  evidenceDir,
  packetsDir,
  readClaim,
} from "../../src/board.js";
import { freeze } from "../../src/freeze.js";
import { createClaim, releaseClaim } from "../../src/claim.js";
import { gateClaim } from "../../src/gate.js";
import { validateAll } from "../../src/validate.js";
import type { L1, ReturnPacket, ColdStart } from "../../src/types.js";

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

async function setupFrozen(
  root: string,
  l1Overrides: Partial<L1> = {},
): Promise<void> {
  const d = draftDir(root);
  await mkdir(d, { recursive: true });
  await writeFile(join(d, "L0.md"), GOOD_L0, "utf8");
  await writeFile(
    join(d, "L1.json"),
    JSON.stringify(makeL1(l1Overrides), null, 2),
    "utf8",
  );
  await freeze({ root, toolVersion: "homer 0.1.0" });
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
  const dir = join(evidenceDir(root), claimId);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "return.json"), JSON.stringify(ret, null, 2), "utf8");
}

describe("gateClaim", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-gate-"));
    await mkdir(join(root, ".homer", "claims"), { recursive: true });
    await mkdir(join(root, ".homer", "contracts"), { recursive: true });
    await mkdir(join(root, ".homer", "evidence"), { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("no return → EVIDENCE_MISSING", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await expect(
      gateClaim({ root, claimId: "c1" }),
    ).rejects.toMatchObject({ code: "EVIDENCE_MISSING" });
  });

  it("bad path → PATH_NOT_ALLOWED", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await writeReturn(
      root,
      "c1",
      goodReturn("c1", { files_touched: ["docs/readme.md"] }),
    );
    await expect(
      gateClaim({ root, claimId: "c1" }),
    ).rejects.toMatchObject({ code: "PATH_NOT_ALLOWED" });
  });

  it("forbidden path → FORBIDDEN_TOUCHED", async () => {
    await setupFrozen(root);
    // Claim must cover secrets/** for match of allowed, but forbidden blocks.
    // Claim allowed is src/** only — secrets would be PATH_NOT_ALLOWED first.
    // Allow secrets in claim but it's in L1.forbidden → createClaim should reject.
    // Instead: claim src/** and L1 forbidden doesn't include something under src.
    // Use extraForbidden empty; put forbidden under claim by claiming src/** and
    // touching a path that matches L1.forbidden with a custom setup.
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    // Manually craft: claim forbidden includes secrets; files_touched secrets/x
    // won't pass allowed. Better: freeze with allowed **/* and forbidden secrets/**
    root = await mkdtemp(join(tmpdir(), "homer-gate-forb-"));
    await mkdir(join(root, ".homer", "claims"), { recursive: true });
    await mkdir(join(root, ".homer", "contracts"), { recursive: true });
    await mkdir(join(root, ".homer", "evidence"), { recursive: true });
    await setupFrozen(root, {
      allowed_paths: ["**/*"],
      forbidden_paths: ["secrets/**"],
    });
    // createClaim will reject secrets in allowed; claim **/* conflicts with forbidden
    // So claim a path that is covered but files_touched hits forbidden:
    // allowed **/* covers src/**; claim src/** and also need files under secrets
    // not in claim allowed. Claim **/* is rejected by conflicts with forbidden.
    // Claim tests/** and src/** separately...
    // Actually gate checks claim.forbidden ∪ L1.forbidden via matchPattern.
    // createClaim merges L1.forbidden into claim.forbidden.
    // If claim.allowed is src/**, and we touch secrets/x → PATH_NOT_ALLOWED (not in allowed).
    // To get FORBIDDEN_TOUCHED: path must match claim.allowed AND match forbidden.
    // That requires allowed and forbidden to both match same path — e.g. allowed **/*
    // and forbidden secrets/**, claim allowed = **/* but createClaim rejects **/*
    // vs forbidden secrets/** via conflictsPattern.
    // Spec: claim allowed must not conflictsPattern with forbidden at create.
    // So create-time prevents overlapping allowed/forbidden patterns.
    // FORBIDDEN_TOUCHED can still happen if L1.forbidden is broader match than
    // conflictsPattern at create? Or if forbidden is file-level via matchPattern
    // while claim was DIR_PREFIX that doesn't conflictsPattern with a nested F.
    // e.g. claim allowed src/**, L1.forbidden secrets/** — no overlap.
    // Use claim allowed src/**, L1 forbidden src/secret.ts (LITERAL).
    // conflictsPattern(src/**, src/secret.ts) = true → create rejects.
    // So create prevents this.
    // Gate still checks for defense. We'll unit-test by writing claim directly.
    const { writeClaim } = await import("../../src/board.js");
    await writeClaim(root, {
      schema_version: 1,
      id: "evil",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: ["src/secret.ts"],
      status: "active",
      owner: "a",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    });
    await writeReturn(
      root,
      "evil",
      goodReturn("evil", { files_touched: ["src/secret.ts"] }),
    );
    await expect(
      gateClaim({ root, claimId: "evil" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN_TOUCHED" });
  });

  it("missing acceptance → ACCEPTANCE_MISSING", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await writeReturn(
      root,
      "c1",
      goodReturn("c1", {
        evidence: {
          commands: [
            {
              id: "wrong-id",
              command: "npm test",
              exit_code: 0,
              logged_at: "2026-08-05T00:00:00.000Z",
            },
          ],
        },
      }),
    );
    await expect(
      gateClaim({ root, claimId: "c1" }),
    ).rejects.toMatchObject({ code: "ACCEPTANCE_MISSING" });
  });

  it("exit_code fail → ACCEPTANCE_FAILED", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await writeReturn(
      root,
      "c1",
      goodReturn("c1", {
        evidence: {
          commands: [
            {
              id: "acc-1",
              command: "npm test",
              exit_code: 1,
              logged_at: "2026-08-05T00:00:00.000Z",
            },
          ],
        },
      }),
    );
    await expect(
      gateClaim({ root, claimId: "c1" }),
    ).rejects.toMatchObject({ code: "ACCEPTANCE_FAILED" });
  });

  it("open questions → OPEN_QUESTIONS", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await writeReturn(
      root,
      "c1",
      goodReturn("c1", { open_questions: ["what about X?"] }),
    );
    await expect(
      gateClaim({ root, claimId: "c1" }),
    ).rejects.toMatchObject({ code: "OPEN_QUESTIONS" });
  });

  it("allowOpenQuestions permits open_questions", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await writeReturn(
      root,
      "c1",
      goodReturn("c1", { open_questions: ["note"] }),
    );
    const { claim } = await gateClaim({
      root,
      claimId: "c1",
      allowOpenQuestions: true,
    });
    expect(claim.status).toBe("completed");
  });

  it("success completes claim", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await writeReturn(root, "c1", goodReturn("c1"));
    const { claim } = await gateClaim({ root, claimId: "c1" });
    expect(claim.status).toBe("completed");
    expect(readClaim(root, "c1").status).toBe("completed");
  });

  it("gate on released claim → CLAIM_NOT_ACTIVE", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await releaseClaim({ root, id: "c1" });
    await writeReturn(root, "c1", goodReturn("c1"));
    await expect(
      gateClaim({ root, claimId: "c1" }),
    ).rejects.toMatchObject({ code: "CLAIM_NOT_ACTIVE" });
  });

  it("stale contract_version in return fails", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await writeReturn(
      root,
      "c1",
      goodReturn("c1", { contract_version: "v099" }),
    );
    await expect(
      gateClaim({ root, claimId: "c1" }),
    ).rejects.toMatchObject({ code: "VERSION_MISMATCH" });
  });

  it("empty files_touched is allowed", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await writeReturn(
      root,
      "c1",
      goodReturn("c1", { files_touched: [] }),
    );
    const { claim } = await gateClaim({ root, claimId: "c1" });
    expect(claim.status).toBe("completed");
  });
});

describe("validateAll", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-val-"));
    await mkdir(join(root, ".homer", "claims"), { recursive: true });
    await mkdir(join(root, ".homer", "contracts"), { recursive: true });
    await mkdir(join(root, ".homer", "evidence"), { recursive: true });
    await mkdir(join(root, ".homer", "packets"), { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("unfrozen → not ok", () => {
    const r = validateAll(root);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.includes("UNFROZEN"))).toBe(true);
  });

  it("ok when frozen with no packets", async () => {
    await setupFrozen(root);
    const r = validateAll(root);
    expect(r).toEqual({ ok: true });
  });

  it("cold-start with non-empty transcript fails", async () => {
    await setupFrozen(root);
    const claimId = "c1";
    await createClaim({ root, paths: ["src/**"], owner: "a", id: claimId });
    const cs: ColdStart = {
      schema_version: 1,
      claim_id: claimId,
      contract_version: "v001",
      l0_summary: "Do the thing",
      l1_slice: { acceptance_ids: ["acc-1"] },
      allowed_paths: ["src/**"],
      forbidden_paths: [],
      transcript: "secret conversation",
    };
    const dir = join(packetsDir(root), claimId);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "cold-start.json"), JSON.stringify(cs), "utf8");
    const r = validateAll(root);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.some((e) => e.includes("transcript"))).toBe(true);
    }
  });

  it("valid cold-start passes", async () => {
    await setupFrozen(root);
    const claimId = "c1";
    await createClaim({ root, paths: ["src/**"], owner: "a", id: claimId });
    const cs: ColdStart = {
      schema_version: 1,
      claim_id: claimId,
      contract_version: "v001",
      l0_summary: "Do the thing",
      l1_slice: { acceptance_ids: ["acc-1"] },
      allowed_paths: ["src/**"],
      forbidden_paths: [],
    };
    const dir = join(packetsDir(root), claimId);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "cold-start.json"), JSON.stringify(cs), "utf8");
    expect(validateAll(root)).toEqual({ ok: true });
  });
});
