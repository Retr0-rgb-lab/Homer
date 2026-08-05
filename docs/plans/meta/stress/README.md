# Suite MS Implementation — Parallel Plans

> Spec: `docs/specs/meta/stress/` v1.1  
> Helpers already seeded: `tests/helpers/spawn-homer-meta.ts`, `meta-board.ts`

## Wave 1 (parallel)

| Plan | Agent owns | Must not touch |
|------|------------|----------------|
| MS-A lifecycle+cli | `tests/meta-stress/lifecycle.test.ts`, expand process if needed | concurrent, chaos, scale |
| MS-B chaos | `tests/meta-stress/chaos-meta.test.ts` | others |
| MS-C concurrent | `tests/meta-stress/concurrent-meta.test.ts`, `scripts/meta-stress/*` | others |
| MS-D gate+coupled | `tests/meta-stress/gate-capture.test.ts`, `coupled-loop.test.ts` | others |

## Wave 2 (parallel after W1)

| Plan | Owns |
|------|------|
| MS-E loop+scale | `proposals-loop.test.ts`, `scale-meta.test.ts` |
| MS-F skill+ci | skill test, package.json scripts, ci.yml, SUPPORT note |

`src/meta/root.ts` already fixed for ROOT_MISMATCH walk.
