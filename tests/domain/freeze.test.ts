import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import {
  currentPath,
  draftDir,
  readClaim,
  readCurrent,
  writeClaim,
} from "../../src/board.js";
import { freeze } from "../../src/freeze.js";
import { HomerError } from "../../src/errors.js";
import type { Claim, L1 } from "../../src/types.js";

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
    version: "v999",
    title: "Test contract",
    interfaces: [],
    acceptance: [{ id: "acc-1", command: "npm test", expect: { exit_code: 0 } }],
    allowed_paths: ["src/**", "tests/**"],
    forbidden_paths: [".homer/contracts/**"],
    single_owner_paths: ["package-lock.json"],
    ...overrides,
  };
}

async function writeDraft(
  root: string,
  opts: { l0?: string; l1?: unknown } = {},
): Promise<void> {
  const d = draftDir(root);
  await mkdir(d, { recursive: true });
  await writeFile(join(d, "L0.md"), opts.l0 ?? GOOD_L0, "utf8");
  await writeFile(
    join(d, "L1.json"),
    JSON.stringify(opts.l1 ?? makeL1(), null, 2),
    "utf8",
  );
}

describe("freeze", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-freeze-"));
    await mkdir(join(root, ".homer", "claims"), { recursive: true });
    await mkdir(join(root, ".homer", "contracts"), { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("missing L0 section → L0_INVALID", async () => {
    await writeDraft(root, { l0: "## 目标\nhi\n" });
    await expect(
      freeze({ root, toolVersion: "homer 0.1.0" }),
    ).rejects.toMatchObject({ code: "L0_INVALID" });
  });

  it("missing draft L0 → L0_INVALID", async () => {
    const d = draftDir(root);
    await mkdir(d, { recursive: true });
    await writeFile(join(d, "L1.json"), JSON.stringify(makeL1()), "utf8");
    await expect(
      freeze({ root, toolVersion: "homer 0.1.0" }),
    ).rejects.toMatchObject({ code: "L0_INVALID" });
  });

  it("illegal L1 → L1_INVALID", async () => {
    await writeDraft(root, {
      l1: { schema_version: 1, title: "x" },
    });
    await expect(
      freeze({ root, toolVersion: "homer 0.1.0" }),
    ).rejects.toMatchObject({ code: "L1_INVALID" });
  });

  it("success creates v001 and current; rewrites draft version", async () => {
    await writeDraft(root, { l1: makeL1({ version: "v999" }) });
    const result = await freeze({
      root,
      toolVersion: "homer 0.1.0",
      approvedBy: "alice",
    });
    expect(result.version).toBe("v001");

    const cur = readCurrent(root);
    expect(cur).toMatchObject({
      version: "v001",
      approved_by: "alice",
    });

    const l1Path = join(root, ".homer", "contracts", "v001", "L1.json");
    expect(existsSync(l1Path)).toBe(true);
    const l1 = JSON.parse(await readFile(l1Path, "utf8"));
    expect(l1.version).toBe("v001");

    const meta = JSON.parse(
      await readFile(
        join(root, ".homer", "contracts", "v001", "meta.json"),
        "utf8",
      ),
    );
    expect(meta).toMatchObject({
      version: "v001",
      approved_by: "alice",
      tool_version: "homer 0.1.0",
    });

    expect(existsSync(join(root, ".homer", "contracts", "v001", "L0.md"))).toBe(
      true,
    );
  });

  it("second freeze → v002; old claim released; path reclaimable", async () => {
    await writeDraft(root);
    await freeze({ root, toolVersion: "homer 0.1.0" });

    const claim: Claim = {
      schema_version: 1,
      id: "claim-old",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: [],
      status: "active",
      owner: "agent",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    };
    await writeClaim(root, claim);

    // Update draft and freeze again
    await writeDraft(root, { l1: makeL1({ title: "Wave 2" }) });
    const r2 = await freeze({ root, toolVersion: "homer 0.1.0" });
    expect(r2.version).toBe("v002");
    expect(readCurrent(root)?.version).toBe("v002");

    // v001 preserved
    expect(
      existsSync(join(root, ".homer", "contracts", "v001", "L1.json")),
    ).toBe(true);

    const old = readClaim(root, "claim-old");
    expect(old.status).toBe("released");
    expect(old.release_reason ?? old.note).toBe("contract_superseded");
  });

  it("draft L1.version mismatch still freezes with correct version", async () => {
    await writeDraft(root, { l1: makeL1({ version: "v042" }) });
    const r = await freeze({ root, toolVersion: "0.1.0" });
    expect(r.version).toBe("v001");
    const l1 = JSON.parse(
      await readFile(
        join(root, ".homer", "contracts", "v001", "L1.json"),
        "utf8",
      ),
    );
    expect(l1.version).toBe("v001");
  });
});
