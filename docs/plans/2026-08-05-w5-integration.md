# W5 Integration + Docs + CI — Implementation Plan

> **For agentic workers:** Spec `07-testing.md` gate C. Last wave.

**Goal:** Evil fixture integration tests, SUPPORT.md, GitHub Actions, dogfood doc, README usage.

**Depends on:** W0–W4 complete  
**File exclusivity:** `tests/integration/**`, `.github/workflows/ci.yml`, `SUPPORT.md`, `docs/dogfood/**`, README usage section

---

### Task 1: Integration fixtures

**Files:**
- Create: `tests/integration/gate-c.test.ts`
- Create: `tests/fixtures/evil-*/` as needed (or create inside test via helpers)

Cover 07 §2:
- freeze supersede  
- claim vectors via domain already — re-check end-to-end CLI  
- evil-forbidden, evil-overlap-claim, evil-unfrozen, evil-stale-version, evil-fake-tests  
- init grok+kimi paths  

Use `runCli` from W3 + temp dirs.

- [ ] **Step 1: Write integration tests (fail until green)**
- [ ] **Step 2: Fix any product bugs found**
- [ ] **Step 3: Commit** `test(w5): gate C integration fixtures`

---

### Task 2: SUPPORT + README + dogfood

**Files:**
- Create: `SUPPORT.md` — capability matrix Grok full / Kimi skills-only  
- Modify: `README.md` — install, quickstart, link specs/plans  
- Create: `docs/dogfood/README.md` — one long-horizon scenario narrative (manual Grok)

- [ ] **Step 1: Write docs**
- [ ] **Step 2: Commit** `docs(w5): SUPPORT matrix and dogfood guide`

---

### Task 3: CI

**Files:**
- Create: `.github/workflows/ci.yml`

```yaml
name: ci
on:
  push:
    branches: [main, feat/**]
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
```

- [ ] **Step 1: Add workflow**
- [ ] **Step 2: Commit** `ci(w5): GitHub Actions test and build`

---

## Acceptance

- [ ] `npm test` full suite green  
- [ ] Gate C checklist in 07 has matching tests  
- [ ] SUPPORT matches 06  
- [ ] No host binary required in CI  

## Spec coverage

- 07 testing, 06 SUPPORT, 00 release readiness  
