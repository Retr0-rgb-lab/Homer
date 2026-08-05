# Homer v1 Implementation Plans

> **For agentic workers:** Use plan files below. Follow TDD, frequent commits. Specs: `docs/specs/` **v1.1**.

**Goal:** Ship Homer TypeScript CLI control plane (freeze / claim / gate / init) with test gate C.

## Wave graph (parallelism)

```text
        ┌─────────────┐
        │ W0 Scaffold │  sequential first
        └──────┬──────┘
               │
       ┌───────┴───────┐
       ▼               ▼
 ┌───────────┐   ┌───────────┐
 │ W1a Paths │   │ W1b L0 +  │  PARALLEL (disjoint files)
 │ + Lease   │   │ Schema/FS │
 └─────┬─────┘   └─────┬─────┘
       └───────┬───────┘
               ▼
        ┌─────────────┐
        │ W2 Domain   │  freeze, claim, gate, validate, board
        └──────┬──────┘
               │
       ┌───────┴───────┐
       ▼               ▼
 ┌───────────┐   ┌───────────┐
 │ W3 CLI    │   │ W4 Init + │  PARALLEL after W2
 │ commands  │   │ Skills    │  (W4 only needs board/init APIs
 └─────┬─────┘   └─────┬─────┘   from W2; can start once
       └───────┬───────┘         freeze/claim/gate exist)
               ▼
        ┌─────────────┐
        │ W5 Fixture  │  integration + SUPPORT + dogfood + CI
        │ + polish    │
        └─────────────┘
```

## Plan files

| Wave | File | Owns (exclusive) |
|------|------|------------------|
| W0 | [2026-08-05-w0-scaffold.md](./2026-08-05-w0-scaffold.md) | `package.json`, `tsconfig*`, `vitest`, `src/index.ts`, `bin/` |
| W1a | [2026-08-05-w1a-paths-lease.md](./2026-08-05-w1a-paths-lease.md) | `src/paths.ts`, `src/lease.ts`, unit tests |
| W1b | [2026-08-05-w1b-schema-l0-fs.md](./2026-08-05-w1b-schema-l0-fs.md) | `src/errors.ts`, `src/types.ts`, `src/schema.ts`, `src/l0.ts`, `src/fsutil.ts`, `schemas/` package copy |
| W2 | [2026-08-05-w2-domain.md](./2026-08-05-w2-domain.md) | `src/board.ts`, `src/freeze.ts`, `src/claim.ts`, `src/gate.ts`, `src/validate.ts` |
| W3 | [2026-08-05-w3-cli.md](./2026-08-05-w3-cli.md) | `src/cli.ts`, `src/commands/*` |
| W4 | [2026-08-05-w4-init-skills.md](./2026-08-05-w4-init-skills.md) | `src/init.ts`, `templates/skills/**` |
| W5 | [2026-08-05-w5-integration.md](./2026-08-05-w5-integration.md) | `tests/integration/**`, `SUPPORT.md`, CI, dogfood doc |

## Global constraints (all plans)

- Spec authority: `docs/specs/**` v1.1  
- Package: `@retr0-rgb-lab/homer`, bin `homer`, Node ≥ 20, TypeScript  
- License: MIT  
- Exit codes: 0/1/2/3/4 per `05-cli.md`  
- No LLM spawn in CLI; no peer agent chat  
- Test runner: vitest  
- Working directory: repo root `E:\学习软件\AI\Homer` (or clone)  
- Branch: prefer `feat/v1-cli` from `main` (do not force-push main without review if others push)  
- Commits: conventional (`feat:`, `test:`, `chore:`)  
- After each wave: `npm test` green  

## Progress ledger

Track completion in `.superpowers/sdd/progress.md` if using SDD, or update this README checkboxes:

- [x] W0  
- [x] W1a  
- [x] W1b  
- [x] W2  
- [x] W3  
- [x] W4  
- [x] W5 (2026-08-05 subagent execution; 121 tests)  
