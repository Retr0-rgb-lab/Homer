# Suite MS — Scale — Spec v1.0

---

## 摘要

压 outcomes / waves / path-prefix / stats rebuild 规模；不压 Homer max_claims 本身。

## 1. 场景

| ID | 规模 | 期望 |
|----|------|------|
| MS-SCALE-1 | 单波 N=100 outcomes（混合 passed/failed）+ close | exit 0；report schema 过；时限 < 30s |
| MS-SCALE-2 | 累计 W=10 closed waves 后 prepare | brief 生成；recent_waves ≤ config |
| MS-SCALE-3 | path prefix 基数 P=500 独特 `seg_i/x` + rebuild | 不 OOM；rebuild 幂等两次计数一致 |
| MS-SCALE-4 | proposals 积压 50 + playbooks 20 + prepare | brief_max_playbooks 截断生效 |
| MS-SCALE-5 | N=200 record-outcome 串行后 stats rebuild ×2 | 幂等；outcomes_total 稳定 |

## 2. 时限

见 `01-metrics.md` §4。CI 可 `it(..., 60000)`。

## 3. 禁止

- 私自把 N 降到不可代表规模而不升规格版本（先 timeout/优化，再 bump `01`+`09`）  
- 依赖外网  
- 用 Homer `max_claims` 压预算本身（属 S-SCALE）  

## 4. 验收

- [ ] MS-SCALE-1,3,5 must  
- [ ] MS-SCALE-2,4 should  
