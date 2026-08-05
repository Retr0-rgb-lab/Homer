# W1b Schema + L0 + FS utils — Implementation Plan

> **For agentic workers:** TDD. Specs: 01, 02, schemas/*

**Goal:** Errors, types, JSON schema validation, L0 slot parsing, atomic writes, find repo root.

**Depends on:** W0  
**Parallel with:** W1a  
**File exclusivity:** files listed only

---

### Task 1: Errors and types

**Files:**
- Create: `src/errors.ts`
- Create: `src/types.ts`
- Create: `tests/errors.test.ts`

**Interfaces:**
- Produces: `HomerError` class with `code: string` and `exitCode: number`
- Produces: codes enum matching 05-cli list
- Types: `Claim`, `L1`, `CurrentPointer`, `ReturnPacket`, etc.

- [ ] **Step 1: Implement errors**

```ts
// src/errors.ts
export type ErrorCode =
  | "UNFROZEN"
  | "L0_INVALID"
  | "L1_INVALID"
  | "CLAIM_CONFLICT"
  | "SINGLE_OWNER_CONFLICT"
  | "BUDGET_EXCEEDED"
  | "CLAIM_EXISTS"
  | "CLAIM_NOT_ACTIVE"
  | "CLAIM_NOT_FOUND"
  | "PATH_NOT_ALLOWED"
  | "FORBIDDEN_TOUCHED"
  | "EVIDENCE_MISSING"
  | "ACCEPTANCE_MISSING"
  | "ACCEPTANCE_FAILED"
  | "ACCEPTANCE_DUP"
  | "OPEN_QUESTIONS"
  | "SCHEMA_INVALID"
  | "NOT_INITIALIZED";

const EXIT: Record<ErrorCode, number> = {
  UNFROZEN: 4,
  L0_INVALID: 1,
  L1_INVALID: 1,
  CLAIM_CONFLICT: 4,
  SINGLE_OWNER_CONFLICT: 4,
  BUDGET_EXCEEDED: 4,
  CLAIM_EXISTS: 4,
  CLAIM_NOT_ACTIVE: 1,
  CLAIM_NOT_FOUND: 1,
  PATH_NOT_ALLOWED: 1,
  FORBIDDEN_TOUCHED: 1,
  EVIDENCE_MISSING: 1,
  ACCEPTANCE_MISSING: 1,
  ACCEPTANCE_FAILED: 1,
  ACCEPTANCE_DUP: 1,
  OPEN_QUESTIONS: 1,
  SCHEMA_INVALID: 1,
  NOT_INITIALIZED: 3,
};

export class HomerError extends Error {
  readonly code: ErrorCode;
  readonly exitCode: number;
  readonly details?: unknown;
  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.exitCode = EXIT[code];
    this.details = details;
  }
}
```

```ts
// src/types.ts
export type ClaimStatus = "active" | "completed" | "failed" | "released";

export interface CurrentPointer {
  version: string;
  frozen_at: string;
  approved_by: string;
}

export interface L1Acceptance {
  id: string;
  command: string;
  expect?: { exit_code?: number };
}

export interface L1 {
  schema_version: 1;
  version: string;
  title: string;
  interfaces: Array<{ name: string; signature?: string; path?: string; note?: string }>;
  acceptance: L1Acceptance[];
  allowed_paths: string[];
  forbidden_paths: string[];
  single_owner_paths: string[];
  budget?: { max_claims?: number };
  stop_conditions?: string[];
  notes?: string;
}

export interface Claim {
  schema_version: 1;
  id: string;
  contract_version: string;
  allowed_paths: string[];
  forbidden_paths: string[];
  status: ClaimStatus;
  owner: string;
  created_at: string;
  updated_at: string;
  note?: string;
  release_reason?: string;
}

export interface ReturnPacket {
  schema_version: 1;
  claim_id: string;
  contract_version: string;
  files_touched: string[];
  patch_ref?: string;
  evidence: {
    commands: Array<{
      id: string;
      command: string;
      exit_code: number;
      logged_at: string;
    }>;
  };
  decisions: string[];
  open_questions: string[];
}
```

- [ ] **Step 2: Test HomerError exit codes**

```ts
import { describe, it, expect } from "vitest";
import { HomerError } from "../src/errors.js";

describe("HomerError", () => {
  it("maps NOT_INITIALIZED to 3", () => {
    expect(new HomerError("NOT_INITIALIZED", "x").exitCode).toBe(3);
  });
  it("maps CLAIM_CONFLICT to 4", () => {
    expect(new HomerError("CLAIM_CONFLICT", "x").exitCode).toBe(4);
  });
});
```

- [ ] **Step 3: Commit**

```bash
git commit -am "feat(w1b): error codes and shared types"
```

---

### Task 2: Copy schemas + Ajv validate

**Files:**
- Create: `schemas/` — copy from `docs/specs/schemas/*.json` (same content)
- Create: `src/schema.ts`
- Create: `tests/schema.test.ts`

**Interfaces:**
- Produces: `validateL1(data: unknown): L1` throws HomerError L1_INVALID/SCHEMA_INVALID
- Produces: `validateClaim`, `validateReturn`, `validateCurrent`, `validateColdStart`

- [ ] **Step 1: Copy JSON schema files**

```bash
mkdir -p schemas
cp docs/specs/schemas/*.json schemas/
```

On Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force schemas
Copy-Item docs/specs/schemas/*.json schemas/
```

- [ ] **Step 2: schema.ts with Ajv**

```ts
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import AjvModule from "ajv";
import addFormats from "ajv-formats";
import { HomerError } from "./errors.js";
import type { Claim, CurrentPointer, L1, ReturnPacket } from "./types.js";

const Ajv = (AjvModule as unknown as { default?: typeof AjvModule }).default ?? AjvModule;
const __dirname = dirname(fileURLToPath(import.meta.url));

function loadSchema(name: string): object {
  const candidates = [
    join(__dirname, "..", "schemas", name),
    join(__dirname, "..", "docs", "specs", "schemas", name),
  ];
  for (const c of candidates) {
    try {
      return JSON.parse(readFileSync(c, "utf8"));
    } catch {
      /* try next */
    }
  }
  throw new Error(`schema not found: ${name}`);
}

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

function makeValidator<T>(file: string, code: "L1_INVALID" | "SCHEMA_INVALID" = "SCHEMA_INVALID") {
  const validate = ajv.compile(loadSchema(file));
  return (data: unknown): T => {
    if (!validate(data)) {
      throw new HomerError(code, ajv.errorsText(validate.errors), validate.errors);
    }
    return data as T;
  };
}

export const validateL1 = makeValidator<L1>("l1.schema.json", "L1_INVALID");
export const validateClaim = makeValidator<Claim>("claim.schema.json");
export const validateReturn = makeValidator<ReturnPacket>("return.schema.json");
export const validateCurrent = makeValidator<CurrentPointer>("current.schema.json");
```

- [ ] **Step 3: Tests for valid/invalid L1**

Minimal valid L1 fixture in test; invalid missing title must throw.

- [ ] **Step 4: Commit**

```bash
git add schemas src/schema.ts tests/schema.test.ts
git commit -m "feat(w1b): Ajv schema validation and package schemas"
```

---

### Task 3: L0 parser

**Files:**
- Create: `src/l0.ts`
- Create: `tests/l0.test.ts`

**Interfaces:**
- Produces: `parseL0(markdown: string): { ok: true } | { ok: false; missing: string[] }`
- Required sections (Chinese): 目标, 非目标, 关键决策, 红线, 验收一句话, 将 spawn 谁

- [ ] **Step 1: Tests**

```ts
import { describe, it, expect } from "vitest";
import { parseL0 } from "../src/l0.js";

const good = `
# L0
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

describe("parseL0", () => {
  it("accepts complete L0", () => {
    expect(parseL0(good).ok).toBe(true);
  });
  it("rejects missing section", () => {
    const r = parseL0("## 目标\nhi\n");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.missing.length).toBeGreaterThan(0);
  });
  it("rejects empty body", () => {
    const r = parseL0(good.replace("做 X", "   "));
    expect(r.ok).toBe(false);
  });
});
```

- [ ] **Step 2: Implement**

Parse `##` headings; for each required title ensure following body until next `##` is non-empty trim.

- [ ] **Step 3: Commit**

```bash
git commit -am "feat(w1b): L0 six-slot parser"
```

---

### Task 4: FS utils + find root

**Files:**
- Create: `src/fsutil.ts`
- Create: `src/root.ts`
- Create: `tests/fsutil.test.ts`

**Interfaces:**
- Produces: `atomicWriteJson(path, data)`, `atomicWriteText(path, text)`
- Produces: `findRepoRoot(startDir: string): string | null` — walk up for `.homer` or package marker; for Homer ops prefer `.homer` parent
- Spec 01: walk up for directory containing `.homer/`

```ts
// findRepoRoot: from startDir upward, if join(dir, ".homer") is directory, return dir
// else null after filesystem root
```

- [ ] **Step 1: Test atomic write roundtrip in os.tmpdir**
- [ ] **Step 2: Implement**
- [ ] **Step 3: Commit**

```bash
git commit -am "feat(w1b): atomic writes and repo root discovery"
```

---

## Acceptance

- [ ] schema validates real L1 from docs  
- [ ] L0 missing slot fails  
- [ ] findRepoRoot works with temp `.homer`  
- [ ] W1a files untouched  

## Spec coverage

- 02 L0, schemas, 01 root discovery, atomic write  
