# PC: homer-meta CLI Process Tests

> **For agentic workers:** Implement task-by-task.  
> **Parallel-safe:** Only create `tests/meta/cli-process.test.ts`  
> **Spec:** `docs/specs/meta/05-cli.md`  
> **工作目录:** `E:\学习软件\AI\Homer`

**Goal:** Subprocess-spawn `node bin/homer-meta.js` covers version/init/prepare/status/validate exit codes without importing CLI module (process surface).

**Architecture:** Mirror `tests/stress/process-cli.test.ts` / `tests/cli` patterns: `spawn` with `--root`, parse JSON when `--json`.

**Tech Stack:** Vitest, `node:child_process`, built `dist/meta/cli.js` via bin.

## Global Constraints

- Run `npm run build` once if `dist/meta/cli.js` missing
- **Write only:** `tests/meta/cli-process.test.ts`
- Do not change `src/meta/cli.ts` unless a command is missing and test proves it (then fix + note)

---

### Task 1: Spawn harness + commands

**Files:**
- Create: `tests/meta/cli-process.test.ts`
- Read: `bin/homer-meta.js`, `tests/stress/process-cli.test.ts` for spawn pattern

**Interfaces:**
- Produces: `spawnMeta(args, cwd)` helper returning `{ code, stdout, stderr }`

- [x] **Step 1: Write process tests**

```typescript
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const REPO = join(__dirname, "../..");
const BIN = join(REPO, "bin", "homer-meta.js");

function spawnMeta(
  args: string[],
  cwd: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [BIN, ...args], {
      cwd,
      env: { ...process.env },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (code) =>
      resolve({ code: code ?? 1, stdout, stderr }),
    );
  });
}

function tempProject(): string {
  const root = mkdtempSync(join(tmpdir(), "meta-cli-"));
  mkdirSync(join(root, ".homer", "contracts", "v001"), { recursive: true });
  writeFileSync(
    join(root, ".homer", "contracts", "current.json"),
    JSON.stringify({
      version: "v001",
      frozen_at: "2026-08-05T00:00:00.000Z",
      approved_by: "human",
    }),
  );
  return root;
}

describe("homer-meta process CLI", () => {
  beforeAll(() => {
    expect(existsSync(BIN)).toBe(true);
    expect(existsSync(join(REPO, "dist", "meta", "cli.js"))).toBe(true);
  });

  it("version exits 0", async () => {
    const r = await spawnMeta(["version", "--json"], REPO);
    expect(r.code).toBe(0);
    const j = JSON.parse(r.stdout);
    expect(j.ok).toBe(true);
    expect(j.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("init + prepare + status + validate", async () => {
    const root = tempProject();
    let r = await spawnMeta(["init", "--root", root, "--json"], REPO);
    expect(r.code).toBe(0);
    expect(existsSync(join(root, ".homer-meta", "config.json"))).toBe(true);

    r = await spawnMeta(["prepare", "--root", root, "--id", "b1", "--json"], REPO);
    expect(r.code).toBe(0);
    const prep = JSON.parse(r.stdout);
    expect(prep.brief_id).toBe("b1");
    expect(prep.brief_hash).toMatch(/^[a-f0-9]{64}$/);

    r = await spawnMeta(
      [
        "wave",
        "open",
        "--root",
        root,
        "--id",
        "w001",
        "--brief-id",
        "b1",
        "--json",
      ],
      REPO,
    );
    expect(r.code).toBe(0);

    r = await spawnMeta(["status", "--root", root, "--json"], REPO);
    expect(r.code).toBe(0);
    const st = JSON.parse(r.stdout);
    expect(st.open_waves).toContain("w001");

    r = await spawnMeta(["validate", "--root", root, "--json"], REPO);
    expect(r.code).toBe(0);
  });

  it("wave open without freeze fails HOMER_UNFROZEN", async () => {
    const root = mkdtempSync(join(tmpdir(), "meta-nofreeze-"));
    await spawnMeta(["init", "--root", root], REPO);
    await spawnMeta(["prepare", "--root", root, "--id", "b1"], REPO);
    const r = await spawnMeta(
      [
        "wave",
        "open",
        "--root",
        root,
        "--id",
        "w001",
        "--brief-id",
        "b1",
        "--json",
      ],
      REPO,
    );
    expect(r.code).not.toBe(0);
    const j = JSON.parse(r.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("HOMER_UNFROZEN");
  });

  it("not initialized status fails NOT_INITIALIZED", async () => {
    const root = mkdtempSync(join(tmpdir(), "meta-empty-"));
    const r = await spawnMeta(["status", "--root", root, "--json"], REPO);
    expect(r.code).toBe(3);
    const j = JSON.parse(r.stdout);
    expect(j.code).toBe("NOT_INITIALIZED");
  });
});
```

- [x] **Step 2: Ensure build then run**

```bash
npm run build
npm test -- tests/meta/cli-process.test.ts
```

Expected: PASS.

If `wave open` option parsing fails (commander global vs subcommand `--root`), fix by putting `--root` before subcommand in spawn args (already done). If still broken, fix `src/meta/cli.ts` option inheritance carefully.

- [x] **Step 3: Commit (if authorized)**

```bash
git add tests/meta/cli-process.test.ts
git commit -m "test(meta): process CLI spawn for init prepare wave validate"
```

## Acceptance

- [x] version / init / prepare / wave open / status / validate via subprocess
- [x] HOMER_UNFROZEN and NOT_INITIALIZED exit codes
