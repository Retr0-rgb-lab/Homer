# Scale Stress — Spec v1.0

---

## 摘要

在单线程/轻并发下压测 **数量级** 与 budget 边界，不引入 LLM。

## 1. 场景

### S-SCALE-1：近 budget

1. L1.budget.max_claims = 5  
2. 成功创建 5 个路径不交的 claim（`slot-0/**` … `slot-4/**`）  
3. 第 6 个 → `BUDGET_EXCEEDED` exit 4  
4. release 一个 → 再 claim 成功  

### S-SCALE-2：50 不交 claim

1. max_claims ≥ 50 或未设置  
2. 创建 50 个 `n{i}/**` active  
3. status/listActive 长度为 50  
4. p95 单次 claim &lt; 500ms（见 01；CI 可放宽至 2s 若标注）  

### S-SCALE-3：claim/release 抖动

循环 K=20：

```text
claim P → release → claim P
```

最终 active 0 或 1（最后一次未 release 则 1）；无残留 completed 误占 lease。

### S-SCALE-4：大 files_touched

1. 单 claim allowed `src/**`  
2. return.files_touched = 200 个 `src/f-{i}.ts` 路径字符串（文件可不必真实存在——若 gate 只校验字符串 match）  
3. 若实现要求文件存在，则 touch 空文件  
4. gate 合法 acceptance → 0  

### S-SCALE-5：多 pattern claim

单 claim allowed_paths 含 30 个字面量路径；与另一 claim 一处相交 → 冲突。

## 2. 实现

- `tests/stress/scale-claims.test.ts`  
- 超时：单测 60s 上限  

## 3. 验收

- [ ] S-SCALE-1..3 必绿  
- [ ] S-SCALE-4..5 必绿  

## 4. 不在范围

- 10k+ claims  
- 性能火焰图强制  

## 5. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
