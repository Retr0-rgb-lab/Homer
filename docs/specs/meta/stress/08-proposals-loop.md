# Suite MS — Proposals & Loop Pollution — Spec v1.0

---

## 摘要

压 C2 治理与 **策略记忆污染** 路径：规则洪泛、假绿固化、promote 链、绕过 playbook。

## 1. 场景

| ID | 注入 | 期望 |
|----|------|------|
| MS-LOOP-1 | 单波触发 ≥3 条 rule_id（对齐 Meta-C fixture 加强） | proposals ≥3；status=proposed |
| MS-LOOP-2 | 同 wave 连续 `propose` 两次 | 不重复刷同一 proposal_id（exist skip） |
| MS-LOOP-3 | 直接写 active playbook 无 source_proposal | validate **warn** PLAYBOOK_NO_PROPOSAL |
| MS-LOOP-4 | promote → prepare | playbooks_applied 含该 id；d1/d2/d5 有 body |
| MS-LOOP-5 | reject 后 promote | PROPOSAL_NOT_OPEN |
| MS-LOOP-6 | promote 后 playbook retire → prepare | 不再出现在 applied（或 status retired 过滤） |
| MS-LOOP-7 | **污染链**：人为写入高置信坏 proposal → promote → prepare | brief 含坏 body（证明生效路径）；**retire 后**下一 prepare 清除——可观测回滚 |
| MS-LOOP-8 | 多波注入相同 failure_class 抬 M1 repeat | R_REPEAT_FAIL 可触发；repeat_rate 数值合理 |
| MS-LOOP-9 | 仅 proposed 不 promote | 下波 prepare **不得**把 proposal body 当 playbook 注入 |

## 2. 假绿对抗（MS-METRIC-GAME）

| ID | 注入 | 期望 |
|----|------|------|
| MS-GAME-1 | A) `--from-homer` 且 claim active、**不**传 gate-result | **USAGE** exit 2 |
| MS-GAME-1b | B) active claim 显式 `--gate-result passed` | **v1 允许 exit 0**（诚实洞）；写入 SUPPORT；**不**当 FAR |
| MS-GAME-1c | C) domain 直写 passed | validate 不强制 fail（v1） |
| MS-GAME-2 | 手写抬高 `lease_conflict_notes` 无匹配 events | `m2.count === notes`（自洽） |

## 3. 验收

- [ ] MS-LOOP-1..6,9 must  
- [ ] MS-LOOP-7..8 should（完整污染叙事）  
