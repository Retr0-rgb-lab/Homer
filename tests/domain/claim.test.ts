import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { draftDir, listActiveClaims, readClaim } from "../../src/board.js";
import { freeze } from "../../src/freeze.js";
import { createClaim, releaseClaim } from "../../src/claim.js";
import { HomerError } from "../../src/errors.js";
import type { L1 } from "../../src/types.js";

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
    acceptance: [{ id: "acc-1", command: "npm test" }],
    allowed_paths: ["src/**", "tests/**", "package-lock.json"],
    forbidden_paths: [".homer/contracts/**"],
    single_owner_paths: ["package-lock.json"],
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

describe("createClaim / releaseClaim", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-claim-"));
    await mkdir(join(root, ".homer", "claims"), { recursive: true });
    await mkdir(join(root, ".homer", "contracts"), { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("unfrozen → UNFROZEN", async () => {
    await expect(
      createClaim({ root, paths: ["src/**"], owner: "a" }),
    ).rejects.toMatchObject({ code: "UNFROZEN" });
  });

  it("creates active claim under current version", async () => {
    await setupFrozen(root);
    const c = await createClaim({
      root,
      paths: ["src/**"],
      owner: "agent-a",
      id: "claim-1",
    });
    expect(c.status).toBe("active");
    expect(c.contract_version).toBe("v001");
    expect(c.allowed_paths).toEqual(["src/**"]);
    expect(c.forbidden_paths).toContain(".homer/contracts/**");
    expect(readClaim(root, "claim-1").id).toBe("claim-1");
  });

  it("overlap → CLAIM_CONFLICT", async () => {
    await setupFrozen(root);
    await createClaim({
      root,
      paths: ["src/**"],
      owner: "a",
      id: "c1",
    });
    await expect(
      createClaim({ root, paths: ["src/foo.ts"], owner: "b", id: "c2" }),
    ).rejects.toMatchObject({ code: "CLAIM_CONFLICT" });
  });

  it("non-overlapping paths succeed", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    const c2 = await createClaim({
      root,
      paths: ["tests/**"],
      owner: "b",
      id: "c2",
    });
    expect(c2.status).toBe("active");
    expect(listActiveClaims(root)).toHaveLength(2);
  });

  it("single_owner double → SINGLE_OWNER_CONFLICT", async () => {
    await setupFrozen(root);
    await createClaim({
      root,
      paths: ["package-lock.json"],
      owner: "a",
      id: "c1",
    });
    // Second claim also touches single_owner via broader? package-lock is literal.
    // Use same path after release would work; without release:
    await expect(
      createClaim({
        root,
        paths: ["package-lock.json"],
        owner: "b",
        id: "c2",
      }),
    ).rejects.toMatchObject({ code: "CLAIM_CONFLICT" });
    // CLAIM_CONFLICT fires first because same path conflicts.
    // For single_owner without path conflict: two claims that both touch
    // package-lock via different overlapping patterns is hard with literal.
    // Spec: single_owner when conflicts(allowed, [S]).
    // Use DIR that doesn't conflict with each other but both touch S? 
    // If S is package-lock.json (literal), only claims including that path touch it.
    // So CLAIM_CONFLICT is correct for double same path.
  });

  it("single_owner via distinct allowed that both touch S", async () => {
    // Re-freeze with single_owner on a DIR_PREFIX and allowed broad
    root = await mkdtemp(join(tmpdir(), "homer-claim-so-"));
    await mkdir(join(root, ".homer", "claims"), { recursive: true });
    await mkdir(join(root, ".homer", "contracts"), { recursive: true });
    await setupFrozen(root, {
      allowed_paths: ["src/**", "lib/**"],
      single_owner_paths: ["src/**"],
      forbidden_paths: [],
    });
    await createClaim({ root, paths: ["src/a/**"], owner: "a", id: "c1" });
    // src/b/** does not conflict with src/a/** but both touch single_owner src/**
    await expect(
      createClaim({ root, paths: ["src/b/**"], owner: "b", id: "c2" }),
    ).rejects.toMatchObject({ code: "SINGLE_OWNER_CONFLICT" });
  });

  it("max_claims → BUDGET_EXCEEDED", async () => {
    await setupFrozen(root, {
      budget: { max_claims: 1 },
      allowed_paths: ["src/**", "tests/**"],
    });
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    await expect(
      createClaim({ root, paths: ["tests/**"], owner: "b", id: "c2" }),
    ).rejects.toMatchObject({ code: "BUDGET_EXCEEDED" });
  });

  it("CLAIM_EXISTS when id reused", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "same" });
    await expect(
      createClaim({ root, paths: ["tests/**"], owner: "b", id: "same" }),
    ).rejects.toMatchObject({ code: "CLAIM_EXISTS" });
  });

  it("path not covered by L1 → PATH_NOT_ALLOWED", async () => {
    await setupFrozen(root, { allowed_paths: ["src/**"] });
    await expect(
      createClaim({ root, paths: ["docs/**"], owner: "a" }),
    ).rejects.toMatchObject({ code: "PATH_NOT_ALLOWED" });
  });

  it("release is idempotent for terminal statuses", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    const r1 = await releaseClaim({ root, id: "c1" });
    expect(r1.status).toBe("released");
    const r2 = await releaseClaim({ root, id: "c1" });
    expect(r2.status).toBe("released");
    // Can reclaim same path after release
    const c2 = await createClaim({
      root,
      paths: ["src/**"],
      owner: "b",
      id: "c2",
    });
    expect(c2.status).toBe("active");
  });

  it("release with failed status", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "c1" });
    const r = await releaseClaim({ root, id: "c1", status: "failed" });
    expect(r.status).toBe("failed");
  });

  it("after freeze v002 old claims released and path reclaimable", async () => {
    await setupFrozen(root);
    await createClaim({ root, paths: ["src/**"], owner: "a", id: "old" });

    // Second freeze
    const d = draftDir(root);
    await writeFile(join(d, "L0.md"), GOOD_L0, "utf8");
    await writeFile(
      join(d, "L1.json"),
      JSON.stringify(makeL1({ title: "v2" }), null, 2),
      "utf8",
    );
    await freeze({ root, toolVersion: "homer 0.1.0" });

    expect(readClaim(root, "old").status).toBe("released");
    const neu = await createClaim({
      root,
      paths: ["src/**"],
      owner: "b",
      id: "new",
    });
    expect(neu.contract_version).toBe("v002");
    expect(neu.status).toBe("active");
  });
});
