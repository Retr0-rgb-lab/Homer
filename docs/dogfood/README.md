# Dogfood — manual long-horizon scenario

Real-model dogfood is **not** a PR gate (see `docs/specs/07-testing.md` §1). Use this as a short manual checklist when exercising Homer on Grok Build (full) or Kimi (skills-only / sequential).

## Goal

Drive a small multi-claim feature through the control plane: freeze a contract, split path claims, implement, gate.

## Prerequisites

- Node ≥ 20  
- Homer available: `npx @retr0-rgb-lab/homer` or local `node bin/homer.js` after `npm run build`  
- Optional host: Grok Build CLI (full) or Kimi Code (skills-only)

## Scenario: “add a tiny util + test”

### 1. Init board + skills

```bash
mkdir demo-homer && cd demo-homer
git init
npx @retr0-rgb-lab/homer init --hosts grok,kimi
```

Confirm:

- `.homer/` layout  
- Grok: `.agents/skills/homer-orchestrate/SKILL.md`  
- Kimi: `.kimi/skills/homer-implementer/SKILL.md`

### 2. Draft contract (human-approved L0)

Edit `.homer/contracts/_draft/L0.md` (six sections filled) and `L1.json`:

- `allowed_paths`: e.g. `src/**`, `tests/**`  
- `forbidden_paths`: e.g. `.homer/contracts/**`  
- `acceptance`: e.g. `{ "id": "acc-1", "command": "npm test", "expect": { "exit_code": 0 } }`

### 3. Freeze

```bash
npx @retr0-rgb-lab/homer freeze --approved-by you
npx @retr0-rgb-lab/homer status
```

Expect `v001` and no active claims.

### 4. Claim paths (orchestrate skill / human)

```bash
npx @retr0-rgb-lab/homer claim --paths "src/**" --owner agent-impl --id util
# optional second non-overlapping claim:
npx @retr0-rgb-lab/homer claim --paths "tests/**" --owner agent-test --id tests
```

**full (Grok):** spawn one subagent per claim with cold-start under `.homer/packets/<id>/`.  
**skills-only (Kimi):** implement claims sequentially in one session.

### 5. Implement + evidence

For each claim:

1. Touch only allowed paths  
2. Write `.homer/evidence/<claim-id>/return.json` with:
   - matching `claim_id` + `contract_version`  
   - `files_touched` inside claim allowed / outside forbidden  
   - `evidence.commands` covering every L1 acceptance id with correct `exit_code`  
   - empty `open_questions` (unless using `gate --allow-open-questions`)

### 6. Gate

```bash
npx @retr0-rgb-lab/homer gate --claim util
npx @retr0-rgb-lab/homer gate --claim tests
npx @retr0-rgb-lab/homer status
```

Expect claims `completed` when packets are honest.

### 7. Negative checks (optional but valuable)

| Action | Expected |
|--------|----------|
| Second claim overlapping `src/**` | `CLAIM_CONFLICT` |
| Touch forbidden path in `files_touched` | `FORBIDDEN_TOUCHED` |
| Empty evidence commands | `ACCEPTANCE_MISSING` |
| Freeze to `v002` while claim active | old claim `released` (`contract_superseded`); path reclaimable |

### 8. Record outcome

Note host, Homer version (`homer version`), pass/fail, and any open issues. Nightly/real-LLM failures should open issues — they do **not** block PR merge.

## Related

- Capability matrix: [SUPPORT.md](../../SUPPORT.md)  
- Gate C checklist: [docs/specs/07-testing.md](../specs/07-testing.md)  
