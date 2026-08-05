# SC — Chaos + Scale

> Specs: stress `05-chaos` v1.1, `07-scale` v1.1

**Goal:** chaos-board and scale-claims tests.

**Depends:** helpers useful; claim mutex (SA) preferred before heavy claim loops.

**Do not modify:** skill templates; claim.ts only if import lock already present.

---

### Task 1: chaos-board.test.ts

Implement S-CHAOS-1..5 from `docs/specs/stress/05-chaos.md`:

1. Truncated claim JSON — no crash; invalid not active  
2. Delete current.json — claim exit 4 UNFROZEN  
3. Delete claim before gate — CLAIM_NOT_FOUND  
4. Junk `.tmp` / `.homer-tmp-*` ignored  
5. Missing evidence dir — EVIDENCE_MISSING  

Use domain APIs and/or spawnHomer.

- [ ] Commit `test(stress): chaos board scenarios`

---

### Task 2: scale-claims.test.ts

S-SCALE-1..5 from `07-scale.md`:

1. max_claims=5 → 6th BUDGET_EXCEEDED; release then ok  
2. 50 disjoint claims (or implement 50 with timeout 60s)  
3. K=20 claim/release unique ids → active 0  
4. Large files_touched (200 paths) gate ok  
5. Multi-pattern claim conflict  

- [ ] Commit `test(stress): scale claims and budget`

---

## Acceptance

- [ ] All SC tests green under `npm test`  
