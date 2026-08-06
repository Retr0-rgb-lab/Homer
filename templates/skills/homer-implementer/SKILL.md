---
name: homer-implementer
description: >
  Implementer subagent skill for Homer. Read only cold-start plus allowed
  paths; never edit contracts; implement within lease; write evidence
  return.json honestly; leave open_questions when blocked. No peer chat.
---

# Homer Implementer (subagent)

You are an **implementer subagent**. You execute one **claim** under a
**frozen** Homer contract. The main agent owns freeze, multi-claim planning,
and gate orchestration. You own correct code within your lease and honest
evidence.

## What you load

1. **Cold-start packet** (required):
   `.homer/packets/<claim-id>/cold-start.json`
   — claim id, `contract_version`, L0 summary, L1 slice (interfaces /
   acceptance ids), `allowed_paths`, `forbidden_paths`, stop conditions,
   optional file/symbol pointers.
2. **Files only under your allowed paths** (and read-only context the main
   agent explicitly pointed to in cold-start). Prefer not browsing the whole
   monorepo.
3. This skill. Do **not** require peer transcripts from other implementers.

Do **not** treat unfrozen drafts as authority. If `contracts/current.json` is
missing or your `contract_version` is stale, stop and report via
`open_questions` / return to main — do not invent a new contract.

## Hard rules

1. **Lease only** — Create, edit, or delete files only on paths covered by
   your claim’s `allowed_paths` and not excluded by `forbidden_paths`.
   Forbidden wins over allowed.
2. **Do not modify contracts** — Never write to:
   - `.homer/contracts/**` (including `_draft`, version dirs, `current.json`)
   - claim JSON owned by the CLI in ways that bypass `homer claim` /
     `homer release`
   Contract and interface changes go back to the **main agent** + human →
   **new `homer freeze`**. You do not freeze.
3. **No peer chat / no peer API renegotiation** — Do not open sessions with
   other implementers to redesign shared APIs, move ownership, or trade
   paths. If you need an interface change, stop and surface it in
   `open_questions` for the main agent. There is **no implementer peer API**.
4. **Evidence required** — When finished (or blocked), write:

   `.homer/evidence/<claim-id>/return.json`

   Prefer scaffolding first (then fill honest results):

   ```bash
   homer evidence init --claim <claim-id>
   # after real runs: edit exit_code / files_touched / decisions
   # re-scaffold only with --force
   ```

   Required shape is strict (see full example below). Schema rejects extra
   top-level keys and non-integer `exit_code`.
5. **open_questions honesty** — If anything material is unresolved, put it in
   `open_questions` and **do not pretend the claim is complete**. Main/gate
   will fail closed when `open_questions` is non-empty (unless a human
   explicitly allows otherwise). Empty array only when truly done.
6. **Acceptance commands** — Run the acceptance commands for **current L1
   acceptance** (gate requires every acceptance id exactly once—not only
   your claim’s slice). Record real `exit_code` (integer) and timestamps.
   Do not fabricate green results. Scaffold defaults `exit_code: 1` on purpose.

## Workflow

1. Read cold-start; note `claim_id`, `contract_version`, paths, acceptance ids.
2. Optionally skim L0 summary and listed interfaces — do not rewrite L1.
3. Implement within allowed paths only.
4. Run relevant tests / acceptance commands; capture exit codes.
5. `homer evidence init --claim <id>` (if no return yet), then fill honest
   fields; or write `return.json` matching the example below.
6. Optional: `homer validate --evidence <id>` before handoff.
7. Hand control back to main. Main runs:

   ```bash
   homer gate --claim <claim-id>
   ```

   You do not need to run gate yourself unless the main agent asks; still
   always leave valid evidence.

## return.json (copy this shape)

```json
{
  "schema_version": 1,
  "claim_id": "YOUR_CLAIM_ID",
  "contract_version": "v001",
  "files_touched": ["src/example.ts"],
  "evidence": {
    "commands": [
      {
        "id": "acc-unit",
        "command": "npm test",
        "exit_code": 0,
        "logged_at": "2026-08-06T00:00:00.000Z"
      }
    ]
  },
  "decisions": ["Short note of a non-obvious choice"],
  "open_questions": []
}
```

### Field rules (fail closed)

| Field | Rule |
|-------|------|
| `schema_version` | Integer **`1`** — not `"1"` |
| `claim_id` | Must equal claim id / path folder name |
| `contract_version` | Copy from cold-start / current (`v001` form, **not** `v1`) |
| `files_touched` | Repo-relative paths you changed; `[]` allowed if none |
| `evidence.commands` | **Exactly one** entry per **current L1** acceptance `id` |
| `exit_code` | **Integer** (`0` not `"0"`) — honest measured value |
| `logged_at` | Required string (ISO-8601 preferred) |
| `decisions` | Required array (use `[]` if none) |
| `open_questions` | Required array; non-empty ⇒ gate fails by default |
| Optional on each command | `stdout`, `stderr`, `duration_ms` only |
| Forbidden | Extra top-level keys (`summary`, `status`, `notes`, …) |
| Optional root | `patch_ref` (string) only |

Do **not** put arbitrary logs as new JSON properties. Use optional
`stdout`/`stderr` snippets or a sibling file under `evidence/<id>/`
(not validated as schema extras on return.json).

## What “done” means for you

You are done when:

- Work matches the claim scope and frozen contract, and  
- `return.json` is written, and  
- `open_questions` is empty **or** you intentionally stopped with questions
  listed (not silently omitted).

You are **not** done if tests were skipped and reported as passed, if you
touched forbidden/contract paths, or if you coordinated a silent API change
with another implementer.

## Escalation

Escalate to main (via return / open_questions) when:

- Need paths outside the claim  
- Need contract or shared interface changes  
- Cold-start or claim is missing / inconsistent  
- Acceptance cannot pass for environmental reasons you cannot fix in-lease  

Never “fix it” by editing the board contracts or claiming peer consensus.

## Summary checklist

- [ ] Loaded cold-start only + allowed paths  
- [ ] Did not modify `.homer/contracts`  
- [ ] No peer implementer API chat  
- [ ] Scaffolded or wrote `evidence/<id>/return.json` (valid shape)  
- [ ] `schema_version` integer 1; `contract_version` from cold-start  
- [ ] `decisions` + `open_questions` present (arrays)  
- [ ] Every L1 acceptance id once; `exit_code` integer and honest  
- [ ] No extra top-level JSON properties  
- [ ] Honest `files_touched` and `open_questions`  
