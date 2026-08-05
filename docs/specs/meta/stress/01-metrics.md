# Suite MS — Metrics — Spec v1.1

> 关联: `../07-metrics-testing.md`（Meta-C 字段定义）、Suite S `01-metrics.md`  

---

## 摘要

定义 **压力下** 的可机检指标。字段形状仍以 Meta-C 为准；本文件增加 **对抗性与并发语义**。

## 1. 主指标（压力下仍必须可解析）

| 指标 | 必填 | 压力断言 |
|------|------|----------|
| M1 `m1_repeat_failure` | `by_class`, `repeat_rate` (nullable) | close 成功后 JSON 可 parse；大 N 不崩 |
| M2 `m2_parallel_friction` | `count` | **单线程**下 `count === lease_conflict_notes`；并发见 §3 |
| M3 `m3_recovery` | `by_action`, `escalations`, `retry_ratio` (nullable) | failed 分母正确；released 不计 failed |
| M4 `guard_m4_brief` | `ok`, `brief_id`, `brief_hash` | 篡改后 `ok` 可为 false，但 report 仍写出 |
| M5 `guard_m5_proposals` | `proposal_count` | 与本波新 proposals 一致 |

## 2. Suite MS 附加计数器

| 名 | 定义 | 目标 |
|----|------|------|
| `silent_corruption` | 损坏板后 status/validate/list **返回 0 且无 error 且产物不可 parse** 的次数 | **= 0** |
| `process_crash` | spawn 无 exit code / 信号杀且无 JSON | **= 0** |
| `contract_write_violations` | meta 命令改写 `.homer/contracts/**` 或 claim.status | **= 0** |
| `false_green_outcomes` | 写入 `gate_result=passed` 而 claim 仍 `active` | **诚实洞（v1）**：显式 `--gate-result passed` **可成功**；from-homer 无 flag 对 active → USAGE。Stress **锁定**行为，**不得**误报为已硬拒绝 |
| `promote_bypass_active` | playbook active 且无 `source_proposal_id` 被 prepare 注入 | validate warn `PLAYBOOK_NO_PROPOSAL`；prepare **仍可能**注入（C2 弱强制）— 见 08 |

## 3. 并发下 wave RMW 语义（锁死文档）

**事实：** v1 对 `waves/<id>.json` 的 `record-event` / `set-claims` / `close` 及 promote 路径均为 read-modify-write，**无文件锁**。`atomicWriteJson` 保证落盘完整，**不**保证逻辑 RMW 不丢更新。

### 3.1 M2 / record-event

| 模式 | Oracle |
|------|--------|
| 串行 N 次 `lease_conflict` event | `notes === N` 且 close 后 `m2.count === N` |
| 并行 N 进程同 wave event | **允许** `notes < N`（lost update）；**禁止**崩溃；assert `m2.count === notes`（自洽） |
| 若未来加 wave 锁 | 升级为 `notes === N` must，并升规格 **minor** |

### 3.2 close / promote / set-claims（与 M2 同级）

| 模式 | v1 Oracle（无锁） |
|------|-------------------|
| 双进程同时 `wave close` 同 id | **允许** 0–2 个 exit 0 + 单份 report 最后写赢；**禁止**崩溃/半 JSON；**串行**第二次 close 必须 `WAVE_NOT_OPEN`(4) |
| 双进程 `promote` 同 proposed id | **硬：** ≤1 active playbook 且 `source_proposal_id` 绑定；proposal 终态 `promoted`；**允许** 双方 exit 0 |
| 并行 `set-claims --merge` | 合法 JSON 数组；**允许**并集不完整；**禁止**截断 |

实现 **should**：对 wave/promote 加互斥后收紧 oracle 并升版本。

## 4. 时限护栏（CI）

| 场景 | 时限（建议） |
|------|----------------|
| 单测 close（≤20 outcomes） | < 5s |
| Scale N=200 outcomes close+rebuild | < 30s（可标 flaky 放宽至 60s，须写进 09） |
| 并发 8 进程 record-event | < 15s 完成全部 |

## 5. 报告形状（可选 suite runner）

```json
{
  "suite": "MS",
  "ok": true,
  "metrics": {
    "silent_corruption": 0,
    "process_crash": 0,
    "contract_write_violations": 0
  }
}
```

## 6. 验收

- [ ] M1–M3 字段在 scale/chaos 后仍符合 schema  
- [ ] silent_corruption = 0  
- [ ] 并发 RMW 语义按 §3 文档化并有测试  

## 7. 版本

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿 |
| v1.1 | 2026-08-05 | Oracle：扩展 RMW 表；false_green 诚实洞 |
