# PD: SUPPORT + Dogfood + init --with-skills

> **For agentic workers:** Implement task-by-task.  
> **Parallel-safe:** Own files only (below).  
> **Spec:** `docs/specs/meta/06-skills.md`, `00-overview.md` §6  
> **工作目录:** `E:\学习软件\AI\Homer`

**Goal:** Document loose coupling (O) in SUPPORT; add dogfood recipe; test `homer-meta init --with-skills`.

**Architecture:** Docs-only + one skill install test. May call `initMeta({ withSkills: true })` or CLI.

**Tech Stack:** Markdown, Vitest.

## Global Constraints

- **Write only:**  
  - `SUPPORT.md` (append section; do not delete existing host matrix)  
  - `docs/dogfood/meta.md` (create)  
  - `tests/meta/init-skills.test.ts` (create)  
- Do not rewrite `README.md` if already has meta section (read first; only add if missing)
- Do not touch `src/meta/**` unless skill install path is broken

---

### Task 1: SUPPORT.md matrix row

**Files:**
- Modify: `SUPPORT.md`
- Read: existing SUPPORT content

- [x] **Step 1: Read SUPPORT.md and append Homer-meta section**

Add (adapt to existing structure):

```markdown
## Homer-meta (optional companion)

| Binary | Board | Coupling |
|--------|-------|----------|
| `homer-meta` | `.homer-meta/` | **Optional (O)** — Homer alone remains valid |

- Reads `.homer/` (claims, evidence, current); **never** writes contracts or claim status.
- Strategy memory: outcomes → wave report → proposals → human **promote** → playbooks → prepare brief.
- Specs: `docs/specs/meta/`.
- Install skills: `homer-meta init --with-skills --hosts grok,kimi`.
```

- [x] **Step 2: Create `docs/dogfood/meta.md`**

```markdown
# Dogfood: Homer-meta one wave

## Goal

Prove prepare → open → outcome → close → promote → prepare2 improves brief.

## Steps

1. `homer init` + freeze a tiny L0/L1 (or use existing board).
2. `homer-meta init --with-skills`
3. `homer-meta prepare` → note brief_id/hash
4. `homer-meta wave open --id w-dog --brief-id <id> --claims <c>`
5. Implement claim; `homer gate --json`
6. `homer-meta record-outcome --claim <c> --wave w-dog` (or --from-cli-json on fail)
7. `homer-meta wave close --id w-dog`
8. Review proposals; `homer-meta promote --proposal <p>`
9. `homer-meta prepare` again — playbook should appear in playbooks_applied
10. `homer-meta validate`

## Success

- wave-report has m1/m2/m3
- second brief lists promoted playbook
- `homer` still works if `.homer-meta` deleted
```

- [x] **Step 3: Write `tests/meta/init-skills.test.ts`**

```typescript
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { initMeta } from "../../src/meta/init.js";
import { mkdirSync, writeFileSync } from "node:fs";

describe("homer-meta init --with-skills", () => {
  it("installs homer-meta skill and patches orchestrate if present", async () => {
    const root = mkdtempSync(join(tmpdir(), "meta-skills-"));
    mkdirSync(join(root, ".agents", "skills", "homer-orchestrate"), {
      recursive: true,
    });
    writeFileSync(
      join(root, ".agents", "skills", "homer-orchestrate", "SKILL.md"),
      "# Homer Orchestrate\n\nBase content.\n",
    );

    await initMeta({
      root,
      withSkills: true,
      hosts: ["grok", "kimi"],
    });

    expect(
      existsSync(join(root, ".agents", "skills", "homer-meta", "SKILL.md")),
    ).toBe(true);
    const orch = readFileSync(
      join(root, ".agents", "skills", "homer-orchestrate", "SKILL.md"),
      "utf8",
    );
    expect(orch).toMatch(/Optional: Homer-meta/);
  });
});
```

- [x] **Step 4: Run**

```bash
npm test -- tests/meta/init-skills.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit (if authorized)**

```bash
git add SUPPORT.md docs/dogfood/meta.md tests/meta/init-skills.test.ts
git commit -m "docs(meta): SUPPORT companion matrix, dogfood, skill init test"
```

## Acceptance

- [x] SUPPORT documents optional O coupling
- [x] dogfood recipe exists
- [x] init --with-skills test green
