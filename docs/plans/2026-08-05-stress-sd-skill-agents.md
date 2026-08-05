# SD — Skill Content + Scripted Agents

> Specs: stress `06-scripted-agents` v1.1, `08-skill-content` v1.0

**Goal:** content tests + adversarial protocol tests/scripts.

**Do not modify:** `src/claim.ts` locking.

---

### Task 1: content.test.ts

- Template substrings per 08 for orchestrate + implementer  
- After init, installed skills hash/content match templates  
- Re-init without force keeps contracts  

- [ ] Commit `test(stress): skill content and init fidelity`

---

### Task 2: adversarial protocol

**Files:**
- `scripts/stress/adversarial/good-implementer.mjs`  
- `evil-overlap.mjs`, `evil-forbidden.mjs`, `evil-fake-tests.mjs`, `evil-contract-touch.mjs` (gate **pass** undeclared)  
- document `evil-lie-exitcode` in tests  
- `tests/skill/adversarial-protocol.test.ts`  

Personas per 06 v1.1.

- [ ] Commit `test(stress): scripted adversarial agent personas`

---

### Task 3: SUPPORT honesty gaps

**Modify:** `SUPPORT.md` — Honesty gap section (undeclared edits; lie exit_code not FAR)

- [ ] Commit `docs(stress): document honesty gaps for gate`

---

## Acceptance

- [ ] skill + adversarial tests green  
