# SE — Concurrent Race + package scripts + CI

> Specs: stress `04-concurrency` v1.1, `09-acceptance-ci` v1.1

**Goal:** S-RACE-1..3 green; npm scripts; optional CI stress steps.

**Depends:** SA claim mutex **must** be merged first.

---

### Task 1: concurrent-claim

**Files:**
- `tests/stress/concurrent-claim.test.ts`  
- `scripts/stress/concurrent-claim.mjs` with `--tmp`

S-RACE-1: N=8 same path, multi-process, 0 retries, exactly 1 active, 1 exit 0, N-1 nonzero.  
S-RACE-2: 4 disjoint paths all succeed.  
S-RACE-3: release then concurrent reclaim → 1 winner.

- [ ] `npm test` green  
- [ ] Commit `test(stress): multi-process claim race uniqueness`

---

### Task 2: package.json scripts + CI

```json
"test:gate-c": "vitest run tests/integration/gate-c.test.ts tests/domain tests/lease.test.ts tests/l0.test.ts tests/schema.test.ts tests/init.test.ts",
"test:stress": "vitest run tests/stress tests/skill",
"stress:cli": "node scripts/stress/cli-harness.mjs",
"stress:wave": "node scripts/stress/run-wave.mjs",
"stress:race": "node scripts/stress/concurrent-claim.mjs",
"stress:agents": "vitest run tests/skill/adversarial-protocol.test.ts"
```

Update `.github/workflows/ci.yml` if needed (npm test already includes stress).

- [ ] Commit `chore(stress): npm scripts and CI for Suite S`

---

## Acceptance

- [ ] `npm run stress:race -- --tmp` exits 0  
- [ ] Full `npm test` green  
- [ ] Baseline ready for user's later feature comparison  
