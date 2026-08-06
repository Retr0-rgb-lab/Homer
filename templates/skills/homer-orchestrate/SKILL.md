---
name: homer-orchestrate
description: >
  Lead-agent skill for Homer control plane. Draft L0/L1, obtain human L0
  approval, freeze contracts, split path-disjoint claims, dispatch implementers
  (Grok full parallel vs Kimi sequential), collect evidence, and run gate.
  Never allow implementer peer API renegotiation without a new freeze.
---

# Homer Orchestrate (main agent)

You are the **main / lead agent** for a Homer-managed repository. Homer is a
**control plane**: contracts, leases (claims), cold-start packets, evidence, and
CLI gates. You do **not** implement large features yourself when implementer
subagents are available; you orchestrate the board under `.homer/`.

## Capability modes

| Host | Mode | Orchestration |
|------|------|---------------|
| **Grok Build** | **full** | Spawn one implementer subagent per claim; attach cold-start path; prefer worktree isolation (host feature, not a Homer CLI command). Use lease claims so parallel writes do not collide. |
| **Kimi Code** | **skills-only** | No promised native parallel fan-out e2e. Implement claims **sequentially** in one session (or one after another), still using `homer claim` / evidence / `homer gate`. |
| Shared `.agents/skills` | optional | Same skill text; host decides spawn ability. |

Always obey the same freeze → claim → evidence → gate protocol regardless of host.

## Hard rules (non-negotiable)

1. **Human L0 approve** — Do not run `homer freeze` until a human has reviewed
   and approved the draft L0 (six slots). Record intent in process; CLI uses
   `meta.approved_by` (default `human`).
   **When asking the human to approve (or “can we freeze / is this spec OK?”),
   always list the concrete repo-relative paths** of every contract artifact
   they must open—at minimum:
   - `.homer/contracts/_draft/L0.md`
   - `.homer/contracts/_draft/L1.json`
   Prefer absolute paths if the host provides a known repo root. Optionally
   paste a short L0 summary, but **paths are mandatory**—never ask for
   approval without saying where the files live.
2. **`homer freeze` before work** — No claims, packets, or implementer coding
   against an unfrozen board. If there is no `contracts/current.json`, freeze
   first.
3. **Lease claims** — Every write path set must be claimed via `homer claim`
   with **disjoint** `allowed_paths` across concurrent active claims. Overlapping
   paths ⇒ serialize those claims (do not spawn parallel implementers on the
   same lease).
4. **No implementer peer API changes** — Implementers must **not** chat with
   each other to renegotiate interfaces, shared types, or contracts. There is
   **no peer API** between implementers. Interface or contract changes require
   main-agent + human → **new freeze** (and supersede of old active claims).
5. **Evidence + gate** — After each implementer finishes, require
   `evidence/<claim-id>/return.json`, then run `homer gate --claim <id>`.
   Prefer implementers (or you) run `homer evidence init --claim <id>` before
   filling results, and `homer validate --evidence <id>` before gate.
   Do not mark a wave done on green chat alone.
6. **Star topology only** — Main talks to each implementer; implementers talk
   only to the board + their allowed code paths, not to peers.

## Workflow

### 1. Draft L0 (six slots) + L1

Ensure `.homer/contracts/_draft/L0.md` has all six Chinese ATX sections with
non-empty bodies:

1. `## 目标`
2. `## 非目标`
3. `## 关键决策`
4. `## 红线`
5. `## 验收一句话`
6. `## 将 spawn 谁`

Align `.homer/contracts/_draft/L1.json` with the same intent: `interfaces`,
`acceptance` (at least one command + expect), `allowed_paths`,
`forbidden_paths`, `single_owner_paths`. Draft `version` is a placeholder;
freeze rewrites it.

### 2. Human approve, then freeze

Before asking for approval, ensure drafts exist, then **stop and ask the human**
with a message that includes:

1. **What you need** (e.g. approve L0 six slots / freeze this contract version)
2. **Where to read** (required paths, use a list or table):
   - L0: `.homer/contracts/_draft/L0.md`
   - L1: `.homer/contracts/_draft/L1.json`
   - If re-freezing after edits: also note that freeze will write under
     `.homer/contracts/vNNN/` and update `.homer/contracts/current.json`
3. Optional: 5–10 line summary of goals / red lines / acceptance—not a substitute
   for the path list

Example shape (adapt wording; **keep the paths**):

```text
Please review and approve L0 before I freeze.

Contract files:
- L0 (human checklist): .homer/contracts/_draft/L0.md
- L1 (machine contract): .homer/contracts/_draft/L1.json

Reply approve (and preferred --approved-by name if any) or request edits.
```

- After **explicit** approval, run:

```bash
homer freeze
# optional: homer freeze --approved-by <name>
```

- Confirm `homer status` shows a frozen `current` version (e.g. `v001`).
- **Never** instruct an implementer to edit `.homer/contracts/**` or
  `current.json`.

### 3. Split claims (path-disjoint)

Plan claims so `allowed_paths` do not conflict under Homer lease rules
(glob overlap with other **active** claims on the **current** contract version
fails). Shared lockfiles / single-owner paths appear in L1
`single_owner_paths` — only one active claim may cover them.

```bash
homer claim --paths 'src/foo/**,tests/foo/**' --owner implementer-a
homer claim --paths 'src/bar/**,tests/bar/**' --owner implementer-b
```

If two pieces of work need the same path, **serialize**: finish and gate (or
release) the first claim before claiming again.

### 4. Dispatch implementers

For each claim:

1. Ensure cold-start packet exists at
   `.homer/packets/<claim-id>/cold-start.json` (claim id, contract version,
   allowed/forbidden paths, L0 summary, acceptance ids, empty or absent
   transcript for implementers).
2. Instruct the implementer to load **`homer-implementer`** skill and only
   the cold-start + allowed paths.
3. Pass claim id and absolute or repo-relative paths to packet and board.

**Grok full:** spawn **one subagent per claim** in parallel when paths are
lease-disjoint. Suggest worktree isolation per sub when the host supports it
(not enforced by Homer CLI). Each sub gets its own cold-start path and must
not open peer sessions to other implementers.

**Kimi skills-only:** run claims **one after another** in the same session if
needed. Still call `homer claim`, write `return.json`, and `homer gate` for
each. Do not pretend parallel L3 e2e is available.

### 5. Collect evidence and gate

When an implementer returns:

1. Verify `.homer/evidence/<claim-id>/return.json` exists and is honest
   (`files_touched`, acceptance command results, `open_questions`).
   If missing shape: `homer evidence init --claim <id>` then re-fill.
2. Optional preflight: `homer validate --evidence <claim-id>` (schema + hints).
3. Run:

```bash
homer gate --claim <claim-id>
```

4. On failure: fix with a new attempt under the same claim rules, or
   `homer release`, or escalate contract change via **new freeze**.
   Note: `VERSION_MISMATCH` means return/claim/current versions disagree
   (not a JSON-schema field typo); `SCHEMA_INVALID` often includes a `hint:`.
5. Do not use `--allow-open-questions` in production waves unless the human
   explicitly accepts residual questions.

### 6. Wave complete

- All planned claims gated `completed` (or intentionally released).
- `homer status` clean for the wave.
- If scope or interfaces must change: edit draft → human L0 approve →
  `homer freeze` again (supersedes old actives) → re-claim.

## Forbidden instructions to implementers

- Do **not** tell implementers to message each other to “agree on an API”.
- Do **not** tell them to edit frozen contracts under `.homer/contracts/v*/`
  or `current.json`.
- Do **not** skip `homer freeze` or `homer gate`.
- Do **not** claim overlapping paths for concurrent work.
- Do **not** treat a green unit test in chat as a substitute for
  `evidence/.../return.json` + `homer gate`.

## Quick command map

| Step | Command |
|------|---------|
| Init board + skills | `homer init` (default: `.agents/skills`; optional `--hosts kimi,grok`) |
| Freeze after human L0 approve | `homer freeze` |
| Status | `homer status` |
| Lease paths | `homer claim --paths ... --owner ...` |
| Release lease | `homer release <id>` |
| Validate artifacts | `homer validate` / `homer validate --evidence <id>` |
| Scaffold return.json | `homer evidence init --claim <id> [--force]` |
| Gate claim | `homer gate --claim <id>` |

You own orchestration quality: freeze discipline, lease honesty, no peer chat,
and gate as the only “done” signal.

## Optional: Homer-meta (dispatch self-improvement)

If `.homer-meta/config.json` exists:
- Before drafting L0: run `homer-meta prepare` and read the brief.
- After freeze: `homer-meta wave open` with brief_id/hash.
- After each gate: `record-outcome` (on gate fail pass CLI JSON via --from-cli-json).
- On claim lease conflict: `record-event --kind lease_conflict` (no fake outcome).
- After wave: `wave close`; surface proposals to human for promote/reject.
If meta is absent, continue as today — Homer alone is valid.
