# PE: Full Acceptance Gate (sequential after PA–PD)

> **For agentic workers:** Run **after** Wave 1 agents finish.  
> **Spec:** `docs/specs/meta/00-overview.md` §6  
> **工作目录:** `E:\学习软件\AI\Homer`

**Goal:** Full `npm run build` + `npm test` green; tick overview acceptance mentally; report gaps.

**Architecture:** Verification only; minimal doc checkbox updates in plans README.

## Global Constraints

- Do not large-refactor
- May fix small breakages found by full suite
- Prefer not force-push

---

### Task 1: Full suite

- [x] **Step 1: Build + test**

```bash
npm run build
npm test
```

Result: build 0; **28 files / 200 tests** all pass (incl. all `tests/meta/**`).

- [x] **Step 2: Smoke CLI** — both bins print `0.1.0`

- [x] **Step 3: Update `docs/plans/meta/README.md` status table**

- [x] **Step 4: Summary** — PA–PD all PASS; Meta-C gaps closed; core `src/meta` already present pre-wave

## Acceptance

- [x] Full suite green
- [x] Both bins version
- [x] Written status for PA–PD
