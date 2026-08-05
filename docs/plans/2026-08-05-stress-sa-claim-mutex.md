# SA — Claim Mutual Exclusion

> **For agentic workers:** REQUIRED: implement with tests. Spec: `docs/specs/03-claim-lease.md` §3.1 steps 8–9 (v1.2); stress `04-concurrency.md` v1.1.

**Goal:** Make `createClaim` safe under multi-process concurrent claims on the same root.

**Architecture:** Hold a per-root lock around listActive → checks → writeClaim. Prefer file lock on `.homer/claims/.lock`.

**Tech Stack:** TypeScript; optional `proper-lockfile` dependency or pure `fs.open` O_EXCL loop.

## Global Constraints

See stress index. **Only** touch claim locking + unit test for lock; race multi-process is SE.

---

### Task 1: Lock helper

**Files:**
- Create: `src/lock.ts`
- Create: `tests/lock.test.ts`
- Modify: `package.json` if adding dependency

**Interfaces:**
```ts
export async function withClaimsLock<T>(
  root: string,
  fn: () => T | Promise<T>,
): Promise<T>;
```

- Lock path: `join(root, ".homer", "claims", ".lock")`  
- Ensure claims dir exists before lock  
- Retry with backoff up to ~5s then throw HomerError (use existing code or SCHEMA_INVALID-adjacent — prefer new is OK only if also update errors; simpler: throw Error with message and map in claim to CLAIM_CONFLICT or keep internal Error → claim wraps as HomerError with message "claims lock timeout" and exit 4 — **use CLAIM_CONFLICT for lock timeout losers is OK for stress** or fail createClaim with clear message)

Implement without new error code if possible: busy-wait O_EXCL on `.lock` file.

```ts
// Minimal O_EXCL lock without new deps:
import { open, unlink, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { claimsDir } from "./board.js"; // or inline path

export async function withClaimsLock<T>(root: string, fn: () => T | Promise<T>): Promise<T> {
  const dir = join(root, ".homer", "claims");
  await mkdir(dir, { recursive: true });
  const lockPath = join(dir, ".lock");
  const start = Date.now();
  let handle;
  while (Date.now() - start < 5000) {
    try {
      handle = await open(lockPath, "wx");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 10 + Math.random() * 20));
    }
  }
  if (!handle) throw new Error("claims lock timeout");
  try {
    return await fn();
  } finally {
    await handle.close();
    try { await unlink(lockPath); } catch { /* ignore */ }
  }
}
```

- [ ] **Step 1:** Test two concurrent `withClaimsLock` serialize (shared counter)  
- [ ] **Step 2:** Implement  
- [ ] **Step 3:** Commit `feat(stress): claims directory lock helper`

---

### Task 2: Wrap createClaim

**Files:**
- Modify: `src/claim.ts` — entire body of `createClaim` inside `await withClaimsLock(root, async () => { ... })`

Note: `createClaim` is already `async`. All callers already await.

- [ ] **Step 1:** Wrap implementation  
- [ ] **Step 2:** `npm test` full suite still green  
- [ ] **Step 3:** Commit `feat(stress): mutex around createClaim per 03 v1.2`

---

## Acceptance

- [ ] All existing tests pass  
- [ ] lock unit test proves serialization  
- [ ] Ready for SE multi-process race  
