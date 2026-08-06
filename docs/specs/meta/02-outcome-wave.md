# Module 02 — Outcome & Wave — Spec v1.1

> 日期: 2026-08-05  
> 关联: schemas/outcome.schema.json, schemas/wave.schema.json, schemas/wave-report.schema.json  
> Oracle: v1.0 → REVISE → v1.1（gate-fail 捕获、record-event/M2、Homer 错误码事实）  

---

## 摘要

定义 **claim 级 outcome**（学习原料）与 **wave 生命周期**（D1/D2 聚合单元）。粒度 **M**：outcome 即时落盘；wave close 聚合 report + 触发 stats/proposals。含 **record-event** 解决 claim 时冲突无 claim 文件的 M2 原料问题。

## 1. Claim Outcome

路径：`.homer-meta/outcomes/<claim-id>.json`

### 1.1 字段

| 字段 | 必填 | 说明 |
|------|------|------|
| `schema_version` | yes | 1 |
| `claim_id` | yes | |
| `wave_id` | yes | 所属 wave |
| `contract_version` | yes | 记录时 current 或 claim 上版本 |
| `recorded_at` | yes | ISO-8601 |
| `gate_result` | yes | `passed` \| `failed` \| `skipped` \| `released` |
| `failure_class` | no | 见 §1.2；failed 时建议填写 |
| `error_code` | no | Homer 错误码字符串（若可知） |
| `files_touched` | no | 从 return 复制 |
| `open_questions` | no | 从 return 复制 |
| `allowed_paths` | no | 从 claim 复制（D2 分析） |
| `owner` | no | claim.owner |
| `recovery_action` | no | D5：见 §1.3 |
| `notes` | no | 短字符串 |
| `source` | no | `from_homer` \| `from_cli_json` \| `manual` |

### 1.2 `failure_class` 枚举

| 值 | 映射来源（启发式） |
|----|-------------------|
| `path` | `PATH_NOT_ALLOWED` / `FORBIDDEN_TOUCHED` |
| `acceptance` | `ACCEPTANCE_MISSING` / `ACCEPTANCE_FAILED` / `ACCEPTANCE_DUP` |
| `open_questions` | `OPEN_QUESTIONS` |
| `lease` | `CLAIM_CONFLICT` / `SINGLE_OWNER_CONFLICT`（**claim 时**冲突：无 claim 文件 → 用 §1.5 `record-event`，不写 outcome） |
| `budget` | `BUDGET_EXCEEDED`（同上，多为 claim 时） |
| `schema` | `SCHEMA_INVALID` / `EVIDENCE_MISSING` / `VERSION_MISMATCH` |
| `released` | 主动 `homer release`（默认 status=released） |
| `other` | 未知 / `CLAIM_NOT_ACTIVE` 等 |

**Homer 错误码事实（只读对齐 `src/errors.ts`）：**  
`PATH_NOT_ALLOWED` · `FORBIDDEN_TOUCHED` · `ACCEPTANCE_MISSING` · `ACCEPTANCE_FAILED` · `ACCEPTANCE_DUP` · `OPEN_QUESTIONS` · `EVIDENCE_MISSING` · `SCHEMA_INVALID` · `VERSION_MISMATCH` · `CLAIM_CONFLICT` · `SINGLE_OWNER_CONFLICT` · `BUDGET_EXCEEDED` · `CLAIM_EXISTS` · `CLAIM_NOT_ACTIVE` · `UNFROZEN`。  
**禁止**使用不存在的码名 `SINGLE_OWNER`。

### 1.3 `recovery_action` 枚举（D5）

| 值 | 含义 |
|----|------|
| `retry_same_claim` | 同 claim 修证据/代码再 gate |
| `release_reclaim` | release 后重新 claim（可调 paths） |
| `local_replan` | 仅失败子树再拆（新 claims，同 wave 或新 wave） |
| `escalate_contract` | 升 L0/L1 新 freeze |
| `abort` | 放弃该切片 |
| `none` | 成功或不适用 |

### 1.4 `record-outcome` 行为

```text
homer-meta record-outcome --claim <id> --wave <wave-id> \
  [--gate-result passed|failed|skipped|released] \
  [--error-code CODE] \
  [--failure-class CLASS] \
  [--recovery-action ACTION] \
  [--from-homer | --no-from-homer] \
  [--from-cli-json <file-or-stdin>]
```

#### 1.4.1 与 Homer 磁盘事实（P0 锁死）

Homer **`gate` 失败不写 claim 终态、不写 failure receipt**：仅 CLI `--json` 输出 `{ ok:false, code, message }`，claim 保持 `active`。因此：

| 来源 | `--from-homer` 能填 | 不能填（须显式或 `--from-cli-json`） |
|------|---------------------|--------------------------------------|
| `claims/<id>.json` | claim_id, owner, allowed_paths, contract_version, status | gate error_code |
| `evidence/.../return.json` | files_touched, open_questions | failure_class |
| claim.status | 见自动映射 | — |

**自动映射（`--from-homer` 默认 true）：**

| claim.status | 默认 gate_result | 备注 |
|---------------|------------------|------|
| `completed` | `passed` | `recovery_action` 默认 `none` |
| `released` | `released` | |
| `failed` | `failed` | 仍建议传 error_code 若可知 |
| `active` | **无默认** | 必须 `--gate-result` 或 `--from-cli-json`；否则 exit 2 `USAGE` |

**失败路径（完整功能 must）：**

1. 主 agent 以 `homer gate --claim <id> --json` 运行；失败时保存 JSON。  
2. `homer-meta record-outcome ... --gate-result failed --from-cli-json <that.json>`  
   - 从 JSON 的 `code` 写入 `error_code`  
   - 按 §1.2 启发式映射 `failure_class`（可被 `--failure-class` 覆盖）  
3. 无 `--from-cli-json` 时：`--gate-result failed` **且** `--error-code` 必填（否则 exit 2）。  

- 覆盖写同 claim_id：允许（幂等更新），更新 `recorded_at`  
- 缺少 `.homer` claim → `HOMER_CLAIM_MISSING`  
- wave 不存在 → `WAVE_NOT_FOUND`  
- wave.status ∈ {`closed`,`aborted`} → **`WAVE_NOT_OPEN`**（exit 4）；禁止晚到 outcome  
- **不**调用 `homer gate`；**不**改变 claim 状态  

### 1.5 Wave 事件 / 摩擦（无 claim 文件时）— M2 原料

Claim **创建失败**（`CLAIM_CONFLICT` / `SINGLE_OWNER_CONFLICT` / `BUDGET_EXCEEDED` / `CLAIM_EXISTS`）时 **没有** `claims/<id>.json`，不得伪造 outcome。

```text
homer-meta record-event --wave <wave-id> \
  --kind lease_conflict|budget|claim_exists|path_overlap_warn|other \
  [--error-code CODE] \
  [--paths p1,p2] \
  [--note <text>] \
  [--from-cli-json <file>]
```

- 追加写入 `waves/<wave-id>.json` 的 `events[]`，并 **原子 +1** `dispatch_log.lease_conflict_notes`（当 kind=`lease_conflict`）  
- 需要 wave **open**；closed → `WAVE_NOT_OPEN`  
- **M2 唯一计数源：** `dispatch_log.lease_conflict_notes`；events 为审计明细  

## 2. Wave

路径：`.homer-meta/waves/<wave-id>.json`

### 2.1 状态机

```text
open → closed
open → aborted
```

不允许 reopen 同 id（新 wave 新 id）。`aborted` 仍可生成残缺 report。

### 2.2 Open 字段

| 字段 | 必填 | 说明 |
|------|------|------|
| `schema_version` | yes | 1 |
| `wave_id` | yes | |
| `status` | yes | `open` |
| `opened_at` | yes | |
| `contract_version` | yes | 打开时 `.homer` current；无 freeze → `HOMER_UNFROZEN` |
| `brief_id` | yes | |
| `brief_hash` | yes | sha256（03） |
| `planned_claims` | yes | string[] |
| `dispatch_log` | yes | 见 §2.3 |
| `events` | no | 默认 `[]` |
| `owner` | no | |

### 2.3 `dispatch_log`（D1/D2 意图）

```json
{
  "decomposition_summary": "string",
  "parallel_groups": [["c1","c2"],["c3"]],
  "serial_reason": "optional string",
  "path_split_notes": "optional string",
  "d5_default_recovery": "retry_same_claim",
  "lease_conflict_notes": 0
}
```

- `parallel_groups`：同组意图并行；组间串行  
- `lease_conflict_notes`：默认 0；仅经 `record-event --kind lease_conflict` 递增  
- validate：open 时 parallel 路径 overlap → **warn**（Homer claim 仍是硬拒绝）  
- **多 open wave：** v1 **允许**；`validate` 默认 **warn** `MULTI_OPEN_WAVES`；`--strict` 可 fail  

### 2.3.1 `events[]`

| 字段 | 必填 | 说明 |
|------|------|------|
| `at` | yes | ISO-8601 |
| `kind` | yes | `lease_conflict` \| `budget` \| `claim_exists` \| `path_overlap_warn` \| `other` |
| `error_code` | no | Homer 码 |
| `paths` | no | string[] |
| `note` | no | |

### 2.3.2 补 planned_claims

```text
homer-meta wave set-claims --id <wave-id> --claims c1,c2[,...] [--merge]
```

- 仅 `status=open`  
- 默认替换 `planned_claims`；`--merge` 并集  

### 2.4 Close

```text
homer-meta wave close --id <wave-id> [--abort]
```

- 收集 `planned_claims` ∪ outcomes 中带该 wave_id 的 claims  
- 写 `waves/<id>.report.json`  
- 更新 `stats/*`（04，全量重算）  
- 运行 proposal ruleset → `proposals/*`（04）  
- wave.status → `closed` 或 `aborted`；写 `closed_at`  

### 2.5 Wave Report 字段（主指标）

| 字段 | 指标 | 说明 |
|------|------|------|
| `m1_repeat_failure` | M1 | `by_class` + `repeat_rate`（相对最近 N closed waves） |
| `m2_parallel_friction` | M2 | **必填** `count` = `lease_conflict_notes`；可选 `serial_forced` |
| `m3_recovery` | M3 | **必填** `by_action`；`escalations`；`retry_ratio`；v1 **不**要求 `steps_to_green` |
| `guard_m4_brief` | 护栏 | `{ ok, brief_id, brief_hash, playbooks_applied }` |
| `guard_m5_proposals` | 护栏 | `{ proposal_count, proposal_ids }` |
| `claims` | — | 每 claim 摘要 |
| `events_summary` | — | events 按 kind 计数 |

## 3. 弱强制（D）

`homer-meta validate` 失败条件（默认 hard）：

| 规则 | 错误码 |
|------|--------|
| 已 record-outcome 的 claim 无对应 wave | `WAVE_ORPHAN_OUTCOME` |
| wave open 缺 brief 或文件缺失 | `BRIEF_MISSING` |
| brief_hash 与文件不一致 | `BRIEF_HASH_MISMATCH` |
| wave close 时 planned 全无 outcome 且非 abort | `WAVE_EMPTY_CLOSE`（默认 **warn**；`--strict` fail） |
| 晚到 outcome（closed wave） | 写入时即 `WAVE_NOT_OPEN` |

**不**阻断 `homer gate`。

## 4. 验收

- [ ] outcome schema 校验  
- [ ] open 无 current freeze → fail  
- [ ] close 写 report（含 m1/m2/m3 必填子字段）  
- [ ] 重复 record-outcome 幂等  
- [ ] validate 捕获 BRIEF_HASH_MISMATCH  
- [ ] failed via `--from-cli-json` 写入 error_code  
- [ ] record-event 递增 lease_conflict_notes  
- [ ] closed wave 上 record-outcome → WAVE_NOT_OPEN  
