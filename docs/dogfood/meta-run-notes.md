# Meta dogfood run notes (2026-08-05)

Host: **Grok Build full** · Branch: `feat/v1-cli` · Skills: `homer-orchestrate` + `homer-meta` + `homer-implementer`

## §5 Success checklist

| Criterion | Status |
|-----------|--------|
| ≥1 wave report with m1 / m2 / m3 | ✅ `w-dog01.report.json`, `w-dog02.report.json` |
| ≥1 promote; next prepare includes playbook | ✅ `p_0705096b` → `pb_p_0705096b`; brief `bmsfnxfld4cyv` has `playbooks_applied` |
| `homer-meta validate` no errors | ✅ (warn none) |
| meta does not rewrite `contracts/current.json` | ✅ hash stable after meta ops (v001 then v002 freezes only by `homer freeze`) |
| Short run notes written | ✅ this file |

## Wave w-dog01 (architecture, pure refactor)

- **Goal:** extract `src/meta/cli.ts` (~527 lines) into `src/meta/commands/*`; thin-wire CLI; **no behavior change**
- **Contract:** freeze `v001` (approved_by human)
- **Brief:** `bmsfnee36y2im`
- **Claims (serial):**
  - **c1** `src/meta/commands/**` — 14 modules; gate **passed**
  - **c2** `src/meta/cli.ts` — thin commander layer; gate **passed**
- **meta:** prepare → wave open → record-outcome (from_homer) → close
- **Report:** m1 empty; m2 `serial_forced=true`; m3 empty; **proposal_count=0**
  - Why no proposal: no failures; `R_SUCCESS_PATTERN` needs `parallel_groups.length >= 2`
- **Acceptance:** `npm run build` + `npm test -- tests/meta` green
- **Resulting shape:** `cli.ts` ~223 lines, commands under `src/meta/commands/`

## Wave w-dog02 (docs + promote path)

- **Goal:** dogfood notes + link; path-disjoint parallel groups to prove promote/prepare playbook loop
- **Contract:** freeze `v002`
- **Brief:** `bmsfnn959h670` (L0 cited w-dog01 serial lesson)
- **Claims (parallel groups `[["c3"],["c4"]]`):**
  - **c3** `docs/dogfood/meta-run-notes.md` — gate **passed**
  - **c4** `docs/dogfood/meta.md` Run notes link — gate **passed**
- **Proposal:** `p_0705096b` (`R_SUCCESS_PATTERN`, kind=decomposition)
- **Human promote:** `pb_p_0705096b` (promoted_by human)
- **prepare after promote:** brief `bmsfnxfld4cyv` · `playbooks_applied: [{ id: pb_p_0705096b, title: Successful parallel decomposition, score: 100 }]`
  - D1 hints in brief body include the playbook text

## Successes

1. Main agent drove **real CLI** (`homer` / `homer-meta`), not chat-only orchestration
2. Implementer subagents respected leases; gate was the done signal
3. Meta never rewrote Homer contracts
4. Promote is human-only; second prepare injects playbook into D1

## Blockers / honest gaps

| Gap | Note |
|-----|------|
| Wave1 no proposals | Clean serial green wave is silent for ruleset; need fail patterns or multi-group parallel for proposals |
| Failed-gate path not exercised | Did not dogfood `--from-cli-json` this session (optional follow-up) |
| `stats` lag after promote | `status` showed `promoted_playbooks: 0` until `stats rebuild` → 1 (honest hole / rebuild timing) |
| skill text | Optional: document that all-green serial waves emit no proposals; point orchestrators at `R_SUCCESS_PATTERN` needs |

## Skill text tweaks? (optional, not done)

- `homer-meta` / dogfood: one line — “all-green serial waves often yield **zero** proposals; plan a multi-group parallel or intentional recovery path if promote must be proven.”
- Do **not** change freeze/gate semantics for dogfood cosmetics.

## Commands reference (this run)

```text
homer-meta prepare
homer freeze --approved-by human
homer-meta wave open --id w-dog0N --brief-id <b> --claims ... [--parallel ...]
homer claim --id cN --paths ... --owner ...
# implementer → evidence/<id>/return.json
homer gate --claim cN --json
homer-meta record-outcome --claim cN --wave w-dog0N
homer-meta wave close --id w-dog0N
homer-meta promote --proposal <id> --promoted-by human   # human only
homer-meta prepare   # check playbooks_applied
homer-meta validate
```
