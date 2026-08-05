# Suite MS — Acceptance & CI — Spec v1.0

---

## 摘要

定义实现后的 npm scripts、CI job 与 DoD。

## 1. npm scripts（实现时加入）

```json
{
  "test:meta-stress": "vitest run tests/meta-stress",
  "meta-stress:wave": "node scripts/meta-stress/run-meta-wave.mjs",
  "meta-stress:race": "node scripts/meta-stress/concurrent-record.mjs"
}
```

`npm test` 应包含 `tests/meta-stress/**`（或显式 job）。

## 2. CI

| Job | 步骤 |
|-----|------|
| `test`（已有） | 保持 `npm test`（含 Meta-C） |
| `meta-stress`（新增） | `npm run build` → `npm run test:meta-stress` → `meta-stress:wave --tmp` → `meta-stress:race --tmp`（可选） |

- 无外网、无 API key  
- Windows + Ubuntu 矩阵 **should** 与主 CI 一致  

## 3. Definition of Done

- [ ] `docs/specs/meta/stress/*` 本套规格（已完成规格即勾选本文件实现项时）  
- [ ] helpers: spawn-homer-meta, meta-board, load-meta-fixture  
- [ ] fixtures/meta ≥5  
- [ ] tests/meta-stress 覆盖：CLI、RACE、CHAOS、LIFE、GATE、LOOP、SCALE、COUPLED、**SKILL**  
- [ ] silent_corruption=0；process_crash=0；contract_write_violations=0  
- [ ] MS-RACE-1/3/4/5 并发语义与 `01`§3 一致（无锁文档化）  
- [ ] MS-CHAOS-7 ROOT_MISMATCH 绿（含 `root.ts` 修复若需要）  
- [ ] 不重复 Meta-C 单进程矩阵作为唯一覆盖  
- [ ] SUPPORT 或 README 链到 Suite MS；诚实洞（false_green 显式 passed）写入 SUPPORT  
- [ ] Oracle 审规格（v1.1）  

## 4. 与 Meta-C 关系

- Meta-C **不删除**；Suite MS **增量**  
- 禁止把 Suite MS 降级为只跑 Meta-C  

## 5. 版本

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿 |
| v1.1 | 2026-08-05 | Oracle REVISE 合入 |
