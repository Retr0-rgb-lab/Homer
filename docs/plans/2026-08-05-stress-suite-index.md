# Stress Suite S — Parallel Implementation Index

> **For agentic workers:** Spec authority `docs/specs/stress/**` **v1.1**. Product claim mutex: `docs/specs/03-claim-lease.md` **v1.2**.  
> User is developing a separate feature later — this branch delivers **baseline stress** for before/after comparison.

**Goal:** Implement Stress Suite S (no nightly dogfood) so `npm test` includes concurrency, chaos, scale, process CLI, fixtures, scripted agents, skill content.

## Wave graph

```text
        ┌──────────────────┐
        │ SA: Claim mutex  │  MUST first (03 v1.2)
        │    (src/claim)   │
        └────────┬─────────┘
                 │
    ┌────────────┼────────────┐
    │            │            │  PARALLEL after SA (or SB helpers can start with SA)
    ▼            ▼            ▼
┌────────┐  ┌────────┐  ┌────────────┐
│ SB:    │  │ SC:    │  │ SD: Skill  │
│ helpers│  │ chaos  │  │ content +  │
│ fixture│  │ scale  │  │ adversarial│
│ process│  │        │  │            │
│ wave   │  │        │  │            │
└───┬────┘  └───┬────┘  └─────┬──────┘
    └───────────┼─────────────┘
                ▼
        ┌───────────────┐
        │ SE: scripts   │  package.json, SUPPORT, CI
        │ + race tests  │  (race needs SA green)
        └───────────────┘
```

**Practical parallel dispatch:**

| Wave | Plans | Files exclusive |
|------|-------|-----------------|
| 1 | SA + SB (helpers only, no race yet) | SA: `src/claim.ts`, lock util; SB: helpers, fixtures, process |
| 2 | SC ∥ SD ∥ SE-race | SC: stress chaos/scale; SD: skill/*; SE: concurrent-claim + scripts |

## Plan files

| ID | File |
|----|------|
| SA | [2026-08-05-stress-sa-claim-mutex.md](./2026-08-05-stress-sa-claim-mutex.md) |
| SB | [2026-08-05-stress-sb-fixtures-cli.md](./2026-08-05-stress-sb-fixtures-cli.md) |
| SC | [2026-08-05-stress-sc-chaos-scale.md](./2026-08-05-stress-sc-chaos-scale.md) |
| SD | [2026-08-05-stress-sd-skill-agents.md](./2026-08-05-stress-sd-skill-agents.md) |
| SE | [2026-08-05-stress-se-race-scripts-ci.md](./2026-08-05-stress-se-race-scripts-ci.md) |

## Global constraints

- Specs: `docs/specs/stress/*` v1.1; claim mutex `03` v1.2  
- Branch: `feat/v1-cli`  
- No nightly Grok dogfood  
- Green-wave acceptance **A'** only (`acc-all`)  
- S-RACE-1: N=8, 0 retries, exactly 1 active  
- FAR=0 on structural evil; honesty gaps documented not FAR  
- `npm test` must stay green including new tests  
- Commit conventional; push feat/v1-cli when waves done  

## Progress

- [x] SA claim mutex (`withClaimsLock`)  
- [x] SB fixtures + process CLI  
- [x] SC chaos + scale  
- [x] SD skill + adversarial  
- [x] SE race + scripts + SUPPORT  

**Baseline for feature comparison:** `feat/v1-cli` after Suite S green (~179 tests; S-RACE-1 N=8 uniqueness).  
 
