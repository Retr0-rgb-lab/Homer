# Homer-meta Parallel Plans (completion / Meta-C)

> **Spec:** `docs/specs/meta/` v1.1  
> **Baseline:** Core `src/meta/**` + `bin/homer-meta.js` already implemented (uncommitted).  
> These plans close **Meta-C gaps** with **file-disjoint** work for parallel agents.

## Wave structure

```text
Wave 1 (FULL PARALLEL — no shared write paths):
  PA  rules-stats     → tests/meta/rules-stats.test.ts (+ optional src/meta/proposals.ts only if rules broken)
  PB  evil-fixtures   → tests/meta/evil.test.ts
  PC  cli-process     → tests/meta/cli-process.test.ts
  PD  docs-skills     → SUPPORT.md, docs/dogfood/meta.md, tests/meta/init-skills.test.ts

Wave 2 (after Wave 1, single agent):
  PE  acceptance-gate → mark 00-overview acceptance; npm test full; optional commit packaging
```

## File ownership (do not cross)

| Plan | Owns (write) | Must not touch |
|------|--------------|----------------|
| **PA** | `tests/meta/rules-stats.test.ts` | other test files, SUPPORT, CLI tests |
| **PB** | `tests/meta/evil.test.ts` | same |
| **PC** | `tests/meta/cli-process.test.ts` | same |
| **PD** | `SUPPORT.md`, `docs/dogfood/meta.md`, `tests/meta/init-skills.test.ts` | `src/meta/**` unless skill install broken |
| **PE** | plan checkboxes / status only | large refactors |

## Plans

| File | Goal | Wave 1 status |
|------|------|---------------|
| [PA-rules-stats.md](./PA-rules-stats.md) | Unit: rules engine ≥3 rule_ids + stats rebuild idempotent | **PASS** |
| [PB-evil.md](./PB-evil.md) | E2/E3/E6/E7 + promote non-open exit 4 | **PASS** |
| [PC-cli-process.md](./PC-cli-process.md) | Spawn `homer-meta` subprocess Meta-C CLI surface | **PASS** |
| [PD-docs-skills.md](./PD-docs-skills.md) | SUPPORT + dogfood + init --with-skills test | **PASS** |
| [PE-acceptance.md](./PE-acceptance.md) | Full suite gate + overview acceptance (sequential) | **PASS** (200 tests, build green) |

## Spec refs

- `docs/specs/meta/04-stats-proposals.md` rules default-v1  
- `docs/specs/meta/07-metrics-testing.md` Meta-C E1–E7  
- `docs/specs/meta/05-cli.md` commands  
- `docs/specs/meta/06-skills.md` install  
