import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildEvidenceSkeleton } from "../../src/commands/evidence.js";
import { validateReturn } from "../../src/schema.js";
import type { Claim, L1 } from "../../src/types.js";

describe("buildEvidenceSkeleton", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-ev-skel-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("produces schema-valid skeleton with exit_code 1 per acceptance", () => {
    const claim: Claim = {
      schema_version: 1,
      id: "c1",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: [],
      status: "active",
      owner: "a",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    };
    const l1: L1 = {
      schema_version: 1,
      version: "v001",
      title: "t",
      interfaces: [],
      acceptance: [
        { id: "acc-a", command: "npm run build", expect: { exit_code: 0 } },
        { id: "acc-b", command: "npm test", expect: { exit_code: 0 } },
      ],
      allowed_paths: ["src/**"],
      forbidden_paths: [],
      single_owner_paths: [],
    };
    const sk = buildEvidenceSkeleton(
      claim,
      l1,
      new Date("2026-08-06T00:00:00.000Z"),
    );
    expect(validateReturn(sk).evidence.commands.map((c) => c.exit_code)).toEqual([
      1, 1,
    ]);
    expect(sk.evidence.commands.map((c) => c.id)).toEqual(["acc-a", "acc-b"]);
  });
});
