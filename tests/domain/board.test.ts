import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  claimsDir,
  contractsDir,
  currentPath,
  draftDir,
  evidenceDir,
  homerDir,
  listActiveClaims,
  packetsDir,
  readClaim,
  readCurrent,
  writeClaim,
} from "../../src/board.js";
import type { Claim, CurrentPointer } from "../../src/types.js";
import { HomerError } from "../../src/errors.js";

describe("board paths", () => {
  it("resolves .homer layout under root", () => {
    const root = "/repo";
    expect(homerDir(root)).toMatch(/\.homer$/);
    expect(contractsDir(root)).toContain(join(".homer", "contracts"));
    expect(draftDir(root)).toContain(join("contracts", "_draft"));
    expect(claimsDir(root)).toContain(join(".homer", "claims"));
    expect(evidenceDir(root)).toContain(join(".homer", "evidence"));
    expect(packetsDir(root)).toContain(join(".homer", "packets"));
    expect(currentPath(root)).toContain(join("contracts", "current.json"));
  });
});

describe("board IO", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-board-"));
    await mkdir(join(root, ".homer", "claims"), { recursive: true });
    await mkdir(join(root, ".homer", "contracts"), { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("readCurrent returns null when missing", () => {
    expect(readCurrent(root)).toBeNull();
  });

  it("readCurrent returns pointer when present", async () => {
    const cur: CurrentPointer = {
      version: "v001",
      frozen_at: "2026-08-05T00:00:00.000Z",
      approved_by: "human",
    };
    await writeFile(currentPath(root), JSON.stringify(cur), "utf8");
    expect(readCurrent(root)).toEqual(cur);
  });

  it("writeClaim / readClaim roundtrip", async () => {
    const claim: Claim = {
      schema_version: 1,
      id: "claim-a",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: [],
      status: "active",
      owner: "agent",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    };
    await writeClaim(root, claim);
    expect(readClaim(root, "claim-a")).toEqual(claim);
  });

  it("readClaim throws CLAIM_NOT_FOUND", () => {
    expect(() => readClaim(root, "missing")).toThrow(HomerError);
    try {
      readClaim(root, "missing");
    } catch (e) {
      expect((e as HomerError).code).toBe("CLAIM_NOT_FOUND");
    }
  });

  it("listActiveClaims filters by status and current version", async () => {
    const cur: CurrentPointer = {
      version: "v002",
      frozen_at: "2026-08-05T00:00:00.000Z",
      approved_by: "human",
    };
    await writeFile(currentPath(root), JSON.stringify(cur), "utf8");

    const base = {
      schema_version: 1 as const,
      allowed_paths: ["src/**"],
      forbidden_paths: [] as string[],
      owner: "a",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    };

    await writeClaim(root, {
      ...base,
      id: "c-active",
      contract_version: "v002",
      status: "active",
    });
    await writeClaim(root, {
      ...base,
      id: "c-released",
      contract_version: "v002",
      status: "released",
    });
    await writeClaim(root, {
      ...base,
      id: "c-stale",
      contract_version: "v001",
      status: "active",
    });

    const active = listActiveClaims(root);
    expect(active.map((c) => c.id)).toEqual(["c-active"]);
  });
});
