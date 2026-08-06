import { describe, it, expect } from "vitest";
import {
  validateL1,
  validateClaim,
  validateReturn,
  validateCurrent,
  validateColdStart,
} from "../src/schema.js";
import { HomerError } from "../src/errors.js";

const validL1 = {
  schema_version: 1 as const,
  version: "v001",
  title: "Example L1",
  interfaces: [{ name: "parseL0", signature: "parseL0(md: string)" }],
  acceptance: [
    {
      id: "tests-green",
      command: "npm test",
      expect: { exit_code: 0 },
    },
  ],
  allowed_paths: ["src/**"],
  forbidden_paths: [".homer/contracts/**"],
  single_owner_paths: [],
};

const validClaim = {
  schema_version: 1 as const,
  id: "claim-1",
  contract_version: "v001",
  allowed_paths: ["src/**"],
  forbidden_paths: [],
  status: "active" as const,
  owner: "agent-a",
  created_at: "2026-08-05T00:00:00.000Z",
  updated_at: "2026-08-05T00:00:00.000Z",
};

const validReturn = {
  schema_version: 1 as const,
  claim_id: "claim-1",
  contract_version: "v001",
  files_touched: ["src/l0.ts"],
  evidence: {
    commands: [
      {
        id: "tests-green",
        command: "npm test",
        exit_code: 0,
        logged_at: "2026-08-05T00:00:00.000Z",
      },
    ],
  },
  decisions: [],
  open_questions: [],
};

const validCurrent = {
  version: "v001",
  frozen_at: "2026-08-05T00:00:00.000Z",
  approved_by: "human",
};

const validColdStart = {
  schema_version: 1 as const,
  claim_id: "claim-1",
  contract_version: "v001",
  l0_summary: "Do the thing",
  l1_slice: { acceptance_ids: ["tests-green"] },
  allowed_paths: ["src/**"],
  forbidden_paths: [],
};

describe("validateL1", () => {
  it("accepts a minimal valid L1", () => {
    const l1 = validateL1(validL1);
    expect(l1.title).toBe("Example L1");
    expect(l1.version).toBe("v001");
  });

  it("rejects missing title with L1_INVALID", () => {
    const bad = { ...validL1, title: undefined };
    delete (bad as { title?: string }).title;
    expect(() => validateL1(bad)).toThrow(HomerError);
    try {
      validateL1(bad);
    } catch (e) {
      expect(e).toBeInstanceOf(HomerError);
      expect((e as HomerError).code).toBe("L1_INVALID");
      expect((e as HomerError).exitCode).toBe(1);
    }
  });

  it("rejects empty acceptance", () => {
    expect(() => validateL1({ ...validL1, acceptance: [] })).toThrow(
      HomerError,
    );
  });
});

describe("validateClaim", () => {
  it("accepts a valid claim", () => {
    expect(validateClaim(validClaim).id).toBe("claim-1");
  });

  it("rejects invalid status", () => {
    expect(() =>
      validateClaim({ ...validClaim, status: "pending" }),
    ).toThrow(HomerError);
  });
});

describe("validateReturn", () => {
  it("accepts a valid return packet", () => {
    expect(validateReturn(validReturn).claim_id).toBe("claim-1");
  });

  it("accepts optional stdout/stderr/duration_ms on commands", () => {
    const withLogs = {
      ...validReturn,
      evidence: {
        commands: [
          {
            ...validReturn.evidence.commands[0]!,
            stdout: "ok",
            stderr: "",
            duration_ms: 12.5,
          },
        ],
      },
    };
    expect(validateReturn(withLogs).evidence.commands[0]!.stdout).toBe("ok");
  });

  it("rejects extra top-level properties with fix hint", () => {
    try {
      validateReturn({ ...validReturn, summary: "nope" });
      expect.fail("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(HomerError);
      expect((e as HomerError).code).toBe("SCHEMA_INVALID");
      expect((e as HomerError).message).toMatch(/additional|summary|hint/i);
    }
  });

  it("rejects string exit_code with integer hint", () => {
    try {
      validateReturn({
        ...validReturn,
        evidence: {
          commands: [
            {
              id: "tests-green",
              command: "npm test",
              exit_code: "0" as unknown as number,
              logged_at: "2026-08-05T00:00:00.000Z",
            },
          ],
        },
      });
      expect.fail("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(HomerError);
      expect((e as HomerError).message).toMatch(/exit_code|integer|hint/i);
    }
  });
});

describe("validateCurrent", () => {
  it("accepts a valid current pointer", () => {
    expect(validateCurrent(validCurrent).version).toBe("v001");
  });

  it("rejects bad version pattern", () => {
    expect(() =>
      validateCurrent({ ...validCurrent, version: "1" }),
    ).toThrow(HomerError);
  });
});

describe("validateColdStart", () => {
  it("accepts a valid cold-start packet", () => {
    expect(validateColdStart(validColdStart).claim_id).toBe("claim-1");
  });
});
