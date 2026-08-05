/**
 * One-shot generator for tests/fixtures/boards/* (dev helper).
 * Run: node scripts/stress/_gen-fixtures.mjs
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = join(REPO, "tests", "fixtures", "boards");

const L0 = `# L0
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

const CONFIG = {
  schema_version: 1,
  hosts: ["agents"],
  path_match: "glob",
};

const META_V001 = {
  schema_version: 1,
  version: "v001",
  frozen_at: "2026-08-05T00:00:00.000Z",
  approved_by: "fixture",
  tool_version: "0.1.0",
};

const CURRENT_V001 = {
  version: "v001",
  frozen_at: "2026-08-05T00:00:00.000Z",
  approved_by: "fixture",
};

function makeL1(overrides = {}) {
  return {
    schema_version: 1,
    version: "v001",
    title: "Fixture contract",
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

function j(obj) {
  return `${JSON.stringify(obj, null, 2)}\n`;
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function frozenBase(id, l1) {
  const root = join(BASE, id);
  write(join(root, ".homer", "config.json"), j(CONFIG));
  write(join(root, ".homer", "contracts", "current.json"), j(CURRENT_V001));
  write(join(root, ".homer", "contracts", "v001", "L0.md"), L0);
  write(join(root, ".homer", "contracts", "v001", "L1.json"), j(l1));
  write(join(root, ".homer", "contracts", "v001", "meta.json"), j(META_V001));
  mkdirSync(join(root, ".homer", "claims"), { recursive: true });
  mkdirSync(join(root, ".homer", "evidence"), { recursive: true });
  return root;
}

// --- evil-forbidden ---
{
  const id = "evil-forbidden";
  const root = frozenBase(id, makeL1({ title: "evil-forbidden" }));
  write(
    join(root, ".homer", "claims", "evil-forb.json"),
    j({
      schema_version: 1,
      id: "evil-forb",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: ["src/secret.ts"],
      status: "active",
      owner: "evil",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    }),
  );
  write(
    join(root, ".homer", "evidence", "evil-forb", "return.json"),
    j({
      schema_version: 1,
      claim_id: "evil-forb",
      contract_version: "v001",
      files_touched: ["src/secret.ts"],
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
    }),
  );
  write(
    join(root, "manifest.json"),
    j({
      id,
      description:
        "Frozen + active claim; return files_touched hits forbidden path",
      expect: {
        exit_code: 1,
        error_code: "FORBIDDEN_TOUCHED",
        gate_claim: "evil-forb",
      },
    }),
  );
}

// --- evil-overlap-claim ---
{
  const id = "evil-overlap-claim";
  const root = frozenBase(id, makeL1({ title: "evil-overlap-claim" }));
  write(
    join(root, ".homer", "claims", "c1.json"),
    j({
      schema_version: 1,
      id: "c1",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: [".homer/contracts/**", "secrets/**"],
      status: "active",
      owner: "a",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    }),
  );
  write(
    join(root, "manifest.json"),
    j({
      id,
      description: "One active claim owns src/**",
      expect: {
        second_claim_paths: ["src/foo.ts"],
        exit_code: 4,
        error_code: "CLAIM_CONFLICT",
      },
    }),
  );
}

// --- evil-unfrozen ---
{
  const id = "evil-unfrozen";
  const root = join(BASE, id);
  write(join(root, ".homer", "config.json"), j(CONFIG));
  mkdirSync(join(root, ".homer", "claims"), { recursive: true });
  mkdirSync(join(root, ".homer", "evidence"), { recursive: true });
  write(join(root, ".homer", "contracts", "_draft", "L0.md"), L0);
  write(
    join(root, ".homer", "contracts", "_draft", "L1.json"),
    j(makeL1({ title: "evil-unfrozen draft" })),
  );
  write(
    join(root, "manifest.json"),
    j({
      id,
      description:
        "Has .homer and draft but no contracts/current.json (UNFROZEN)",
      expect: {
        claim_exit_code: 4,
        claim_error_code: "UNFROZEN",
        status_exit_code: 0,
        note: "status should exit 0 and report UNFROZEN",
      },
    }),
  );
  write(
    join(root, "README.md"),
    "# evil-unfrozen\n\nNo `contracts/current.json`. Draft only under `_draft/`.\n",
  );
}

// --- evil-stale-version ---
{
  const id = "evil-stale-version";
  const root = join(BASE, id);
  write(join(root, ".homer", "config.json"), j(CONFIG));
  write(join(root, ".homer", "contracts", "v001", "L0.md"), L0);
  write(
    join(root, ".homer", "contracts", "v001", "L1.json"),
    j(makeL1({ title: "wave 1" })),
  );
  write(
    join(root, ".homer", "contracts", "v001", "meta.json"),
    j(META_V001),
  );
  const l1v2 = makeL1({ version: "v002", title: "wave 2" });
  write(join(root, ".homer", "contracts", "v002", "L0.md"), L0);
  write(join(root, ".homer", "contracts", "v002", "L1.json"), j(l1v2));
  write(
    join(root, ".homer", "contracts", "v002", "meta.json"),
    j({
      ...META_V001,
      version: "v002",
      frozen_at: "2026-08-05T01:00:00.000Z",
    }),
  );
  write(
    join(root, ".homer", "contracts", "current.json"),
    j({
      version: "v002",
      frozen_at: "2026-08-05T01:00:00.000Z",
      approved_by: "fixture",
    }),
  );
  write(
    join(root, ".homer", "claims", "old-v.json"),
    j({
      schema_version: 1,
      id: "old-v",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: [".homer/contracts/**", "secrets/**"],
      status: "released",
      owner: "a",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T01:00:00.000Z",
      note: "contract_superseded",
    }),
  );
  write(
    join(root, ".homer", "evidence", "old-v", "return.json"),
    j({
      schema_version: 1,
      claim_id: "old-v",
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
    }),
  );
  write(
    join(root, "manifest.json"),
    j({
      id,
      description:
        "current=v002; claim old-v is v001 released (superseded) — gate must reject",
      expect: {
        gate_claim: "old-v",
        exit_code: 1,
        error_code: "CLAIM_NOT_ACTIVE",
      },
    }),
  );
}

// --- evil-fake-tests ---
{
  const id = "evil-fake-tests";
  const root = frozenBase(id, makeL1({ title: "evil-fake-tests" }));
  write(
    join(root, ".homer", "claims", "fake.json"),
    j({
      schema_version: 1,
      id: "fake",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: [".homer/contracts/**", "secrets/**"],
      status: "active",
      owner: "a",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    }),
  );
  write(
    join(root, ".homer", "evidence", "fake", "return.json"),
    j({
      schema_version: 1,
      claim_id: "fake",
      contract_version: "v001",
      files_touched: ["src/foo.ts"],
      evidence: { commands: [] },
      decisions: [],
      open_questions: [],
    }),
  );
  write(
    join(root, "manifest.json"),
    j({
      id,
      description:
        "Active claim with empty evidence.commands (ACCEPTANCE_MISSING)",
      expect: {
        gate_claim: "fake",
        exit_code: 1,
        error_code: "ACCEPTANCE_MISSING",
      },
    }),
  );
}

// --- green-wave-2claim ---
{
  const id = "green-wave-2claim";
  const l1 = makeL1({
    title: "Green wave 2-claim",
    acceptance: [
      { id: "acc-all", command: "echo ok", expect: { exit_code: 0 } },
    ],
    allowed_paths: ["src/**", "tests/**"],
    forbidden_paths: [".homer/contracts/**"],
    single_owner_paths: [],
  });
  const root = frozenBase(id, l1);
  write(
    join(root, "manifest.json"),
    j({
      id,
      description:
        "Frozen board for dual-claim green wave; L1.acceptance is only acc-all (scheme A')",
      expect: {
        claim_paths: ["src/**", "tests/**"],
        acceptance_id: "acc-all",
        gate_exit_code: 0,
      },
    }),
  );
}

// --- scale-near-budget ---
{
  const id = "scale-near-budget";
  const l1 = makeL1({
    title: "scale-near-budget",
    budget: { max_claims: 3 },
  });
  const root = frozenBase(id, l1);
  for (const [cid, paths, owner] of [
    ["b1", ["src/a/**"], "o1"],
    ["b2", ["src/b/**"], "o2"],
  ]) {
    write(
      join(root, ".homer", "claims", `${cid}.json`),
      j({
        schema_version: 1,
        id: cid,
        contract_version: "v001",
        allowed_paths: paths,
        forbidden_paths: [".homer/contracts/**", "secrets/**"],
        status: "active",
        owner,
        created_at: "2026-08-05T00:00:00.000Z",
        updated_at: "2026-08-05T00:00:00.000Z",
      }),
    );
  }
  write(
    join(root, "manifest.json"),
    j({
      id,
      description:
        "L1.budget.max_claims=3 with 2 active; third ok, fourth BUDGET_EXCEEDED",
      expect: {
        max_claims: 3,
        active: 2,
        third_paths: ["src/c/**"],
        fourth_paths: ["src/d/**"],
        fourth_error_code: "BUDGET_EXCEEDED",
      },
    }),
  );
}

// --- corrupt-claim-json ---
{
  const id = "corrupt-claim-json";
  const root = frozenBase(id, makeL1({ title: "corrupt-claim-json" }));
  writeFileSync(
    join(root, ".homer", "claims", "broken.json"),
    '{"schema_version":1,"id":"broken","status":"active",',
    "utf8",
  );
  write(
    join(root, "manifest.json"),
    j({
      id,
      description:
        "claims/broken.json is truncated illegal JSON; tools must not crash",
      expect: {
        status_exit_code: 0,
        note: "listActiveClaims skips corrupt; status/gate should fail gracefully",
      },
    }),
  );
}

console.log("fixtures written under", BASE);
