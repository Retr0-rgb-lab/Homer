# Meta-stress scripts (Suite MS)

Process-level helpers for Homer-meta Stress Suite MS.  
Specs: `docs/specs/meta/stress/04-concurrency.md`, `01-metrics.md` §3 (v1.1 RMW honesty).

**Prerequisite:** `npm run build` so `bin/homer-meta.js` can load `dist/`.

## concurrent-record.mjs

MS-RACE-1 multi-process `record-event --kind lease_conflict` (N=8 default, **0 retries**).

```bash
node scripts/meta-stress/concurrent-record.mjs --tmp
node scripts/meta-stress/concurrent-record.mjs --root <dir> [--n 8]
```

Oracle (v1 unlocked RMW):

1. All processes exit (`process_crash = 0`)
2. `lease_conflict_notes` ∈ **[1, N]** — **allow** `notes < N` (lost update)
3. After `wave close`, `m2_parallel_friction.count === notes` (self-consistent)

Exit **0** only if all oracles pass.

## Vitest suite

```bash
npm test -- tests/meta-stress/concurrent-meta.test.ts
```

| ID | Scenario |
|----|----------|
| MS-RACE-1 | N=8 parallel `record-event` lease_conflict |
| MS-RACE-3 | Dual concurrent `wave close` + serial second → `WAVE_NOT_OPEN` |
| MS-RACE-4 | Dual `promote` same proposal → ≤1 active playbook |
| MS-RACE-5 | Parallel `wave set-claims --merge` → valid `planned_claims` |

Helpers: `tests/helpers/spawn-homer-meta.ts`, `tests/helpers/meta-board.ts`.
