# W4 Init + Skills — Implementation Plan

> **For agentic workers:** Spec `06-init-hosts.md` v1.1.

**Goal:** `homer init` creates `.homer/` layout, draft templates, and installs Grok + Kimi skills.

**Depends on:** W0; ideally W2 board layout constants. Can implement templates anytime; `init.ts` needs root/fs from W1b.

**Parallel with:** W3 if only touching `templates/` and `src/init.ts` (not `src/cli.ts`).

**File exclusivity:** `src/init.ts`, `templates/**`, `tests/init.test.ts`, optionally `SUPPORT.md` (or leave SUPPORT to W5)

---

### Task 1: Skill templates

**Files:**
- Create: `templates/skills/homer-orchestrate/SKILL.md`
- Create: `templates/skills/homer-implementer/SKILL.md`
- Create: `templates/draft/L0.md`
- Create: `templates/draft/L1.json`

**orchestrate SKILL.md must include:**
- Write L0 six slots + L1 draft  
- Human approve then `homer freeze`  
- `homer claim` with disjoint paths  
- Grok full: spawn subagents with cold-start; no peer chat  
- Kimi skills-only: sequential OK  
- `homer gate --claim`  
- Forbidden: implementer peer API changes without re-freeze  

**implementer SKILL.md must include:**
- Read only cold-start + allowed paths  
- Do not modify contracts  
- Write evidence return.json  
- open_questions honesty  

- [ ] **Step 1: Write skill files (complete prose, no TBD)**
- [ ] **Step 2: Commit** `docs(w4): skill and draft templates`

---

### Task 2: initProject

**Files:**
- Create: `src/init.ts`
- Create: `tests/init.test.ts`

**Interfaces:**
```ts
export function initProject(opts: {
  root: string;
  hosts?: Array<"grok" | "kimi" | "agents">;
  force?: boolean;
}): { created: string[] };
```

Creates:
```
.homer/README.md
.homer/config.json
.homer/contracts/_draft/L0.md
.homer/contracts/_draft/L1.json
.homer/claims/
.homer/packets/
.homer/evidence/
```

Install skills:
- grok/agents: `.agents/skills/homer-orchestrate/SKILL.md`, `homer-implementer/SKILL.md`
- kimi: `.kimi/skills/homer-orchestrate/SKILL.md`, `homer-implementer/SKILL.md` (and document)

Without force: skip existing skill files and non-empty draft if modified — simplest rule: skip if path exists.

- [ ] **Step 1: Test init creates layout and skill paths**
- [ ] **Step 2: Implement**
- [ ] **Step 3: Wire commands/init.ts if W3 left stub**
- [ ] **Step 4: Commit** `feat(w4): homer init with host skills`

---

## Acceptance

- [ ] `homer init --hosts grok,kimi` in temp dir creates required paths  
- [ ] Skills contain freeze/gate/no-peer language  
- [ ] Second init without force does not wipe frozen contracts  

## Spec coverage

- 01 layout via init, 06 hosts  
