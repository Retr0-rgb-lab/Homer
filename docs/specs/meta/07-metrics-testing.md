# Module 07 — Metrics & Testing (Meta-C) — Spec v1.1

> 日期: 2026-08-05  
> Oracle: v1.1 M2 唯一计数源、from-cli-json 集成、hash 黄金向量  

---

## 摘要

主指标 **M1/M2/M3** 必须出现在 wave-report；过程指标 M4/M5 作护栏字段。测试门槛 **Meta-C**：无 LLM、确定性 fixture。

## 1. 主指标定义

### M1 重复失败下降

- 单位：`failure_class` + 可选 path prefix  
- `repeat_rate` = （本波出现且在 previous window 已出现的 class 数）/（本波失败 class 种数）  
- window 默认最近 3 个 closed waves  
- 分母 0 → `repeat_rate = null`  

### M2 无效并行下降

- **唯一计数源：** `wave.dispatch_log.lease_conflict_notes`（由 `record-event --kind lease_conflict` 递增）  
- validate 的 path overlap **warn 不计入 M2**  
- report：`m2_parallel_friction.count`、可选 `serial_forced`  

### M3 恢复效率

- 对 `gate_result=failed`：`m3_recovery.by_action`  
- `escalations` = `escalate_contract` 次数  
- `retry_ratio` = retry_same_claim / failed；分母 0 → `null`  
- v1 **不**实现 `steps_to_green`  

## 2. 护栏

| Id | 字段 | 含义 |
|----|------|------|
| M4 | `guard_m4_brief.ok` | open 时 hash 校验通过 |
| M5 | `promote_rate` | promoted/total proposals（global） |

CI **不**要求 promote_rate 达标；只要求字段存在。

## 3. 测试门槛 Meta-C

### 3.1 Unit

- hash canonical 稳定 + **黄金向量**  
- schema accept/reject  
- rules engine fixture → 期望 rule_ids  
- stats rebuild 幂等  

### 3.2 Integration（temp dir）

1. init-meta + prepare（空）  
2. 模拟 `.homer` freeze/claim/return  
3. wave open → record-outcome ×N（含 failed via `--from-cli-json`）→ `record-event` lease_conflict → close  
4. assert report m1/m2/m3 必填子字段；`m2.count ≥ 1`  
5. assert proposals 稳定触发 ≥3 类 rule  
6. promote → prepare2 → playbook in brief  
7. validate 绿  
8. 破坏 brief_hash → validate 红  
9. closed wave 上 `record-outcome` → exit 4 `WAVE_NOT_OPEN`  

### 3.3 边界

- 无 `.homer` 时 prepare ok、wave open fail  
- 无 meta 时 `homer status` 仍 ok（回归）  
- promote 非 proposed → exit 4  
- active claim 无 `--gate-result` → exit 2  
- failed 无 error-code 且无 from-cli-json → exit 2  

### 3.4 CI

- `npm test` 包含 `tests/meta/**`  
- 不增加外网依赖  

## 4. 反回归「坏人」剧本

| Id | 剧本 | 期望 |
|----|------|------|
| E1 | 伪造 brief_hash | validate fail |
| E2 | outcome 指向不存在 wave | validate fail |
| E3 | 直接写 playbooks 绕过 promote | validate **warn** |
| E4 | close 两次 | 第二次 fail WAVE_NOT_OPEN |
| E5 | closed wave 上 record-outcome | fail WAVE_NOT_OPEN |
| E6 | 伪造 playbook 无 promote 链 | validate warn |
| E7 | active claim outcome 缺 gate-result | exit 2 USAGE |

## 5. 验收

- [ ] Meta-C 全绿  
- [ ] report 含 m1/m2/m3 必填子字段  
- [ ] 坏人剧本 E1–E7  
