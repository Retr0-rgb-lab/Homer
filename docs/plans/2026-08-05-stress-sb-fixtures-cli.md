# SB — Helpers, Fixtures, Process CLI, run-wave

> Specs: stress `02-fixtures`, `03-cli-process` v1.1

**Goal:** Disk fixtures, load/spawn helpers, process-cli tests, run-wave script.

**Do not modify:** `src/claim.ts` (SA owns).

---

### Task 1: Helpers

**Files:**
- Create: `tests/helpers/board.ts` — extract writeDraft/freeze/claim/goodReturn from gate-c patterns  
- Create: `tests/helpers/load-fixture.ts`  
- Create: `tests/helpers/spawn-homer.ts`

```ts
// spawn-homer.ts
export async function spawnHomer(
  args: string[],
  opts: { root: string; cwd?: string },
): Promise<{ exitCode: number; stdout: string; stderr: string }>;
// node bin/homer.js --root <root> ...args  after build
```

```ts
// load-fixture.ts  
export function loadBoardFixture(id: string): { root: string; cleanup: () => void; manifest?: object };
// copy tests/fixtures/boards/<id> to mkdtemp
```

- [ ] Implement + small unit smoke  
- [ ] Commit `test(stress): helpers for fixtures and spawn`

---

### Task 2: Fixtures (8 boards)

**Files under `tests/fixtures/boards/`:**

- evil-forbidden, evil-overlap-claim, evil-unfrozen, evil-stale-version, evil-fake-tests  
- green-wave-2claim (L1 acceptance **only** `acc-all`)  
- scale-near-budget (max_claims=3)  
- corrupt-claim-json  

Each: `.homer/...` + `manifest.json` per 02-fixtures.

- [ ] Create all 8  
- [ ] Commit `test(stress): board fixtures for Suite S`

---

### Task 3: process-cli + run-wave

**Files:**
- Create: `tests/stress/process-cli.test.ts` — ≥5 cases via spawnHomer; parity runCli vs spawn for conflict  
- Create: `scripts/stress/run-wave.mjs` — `--tmp` flag  
- Create: `scripts/stress/cli-harness.mjs`  
- Create: `scripts/stress/README.md`

green-wave / run-wave: freeze → claim src/** + tests/** → returns with acc-all → gate both.

- [ ] `npm run build && npm test`  
- [ ] Commit `test(stress): process CLI harness and run-wave`

---

## Acceptance

- [ ] spawn works with cwd ≠ root  
- [ ] loadFixture evil-overlap works  
- [ ] run-wave --tmp exits 0  
