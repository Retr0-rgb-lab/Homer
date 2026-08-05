# Module 04 — Stats, Proposals, Playbooks (C2) — Spec v1.1

> 日期: 2026-08-05  
> 关联: schemas/stats-global.schema.json, schemas/stats-by-error-code.schema.json, schemas/stats-by-path-prefix.schema.json, proposal.schema.json, playbook.schema.json  
> Oracle: v1.1 规则 kind 单一化、proposal_id 算法、全量重算  


---

## 摘要

实现治理 **C2**：

- **自动**：累计 **stats**；wave close 时生成 **proposals**（`status=proposed`，不生效）  
- **人批**：`promote` → **playbooks**（生效，进入 prepare）  
- `reject` → 提案关闭  

完整功能含 **default-v1 规则引擎**（≥5 类模板）与 promote 后检索。

## 1. Stats

### 1.1 `stats/global.json`

```json
{
  "schema_version": 1,
  "updated_at": "ISO",
  "waves_closed": 0,
  "outcomes_total": 0,
  "gate_passed": 0,
  "gate_failed": 0,
  "promoted_playbooks": 0,
  "proposals_total": 0,
  "proposals_promoted": 0,
  "proposals_rejected": 0
}
```

### 1.2 `stats/by_error_code.json`

```json
{
  "schema_version": 1,
  "counts": { "ACCEPTANCE_FAILED": 3, "PATH_NOT_ALLOWED": 1 }
}
```

### 1.3 `stats/by_path_prefix.json`

- key：路径第一段或前两段（配置默认 depth=2，如 `src/meta`）  
- value：`{ path_failures, lease_conflicts_noted, claims }`  

更新时机：每次 `record-outcome` 增量；`wave close` 再 reconcile。

## 2. Proposal

路径：`.homer-meta/proposals/<id>.json`

| 字段 | 必填 | 说明 |
|------|------|------|
| `schema_version` | yes | 1 |
| `proposal_id` | yes | |
| `status` | yes | `proposed` \| `promoted` \| `rejected` |
| `kind` | yes | `decomposition` \| `path_split` \| `recovery` |
| `title` | yes | ≤ 120 chars |
| `body` | yes | 可执行建议（自然语言，但应具体） |
| `evidence_refs` | yes | wave_id / claim_id / stats keys |
| `confidence` | yes | `low` \| `medium` \| `high`（规则引擎给出） |
| `created_at` | yes | |
| `source_wave_id` | yes | |
| `rule_id` | yes | 规则模板 id |
| `promoted_playbook_id` | no | promote 后回填 |
| `rejected_reason` | no | |

**自动生成的 proposal 不得**直接写入 `playbooks/`。

## 3. 规则引擎 `default-v1`（完整功能 must）

| rule_id | 触发 | kind | 建议要点 |
|---------|------|------|----------|
| `R_REPEAT_FAIL` | 同 `failure_class` 在最近 3 closed wave 的 outcomes 中出现 ≥2 | **recovery**（主） | 调整默认恢复；body 可提分解建议但不改 kind |
| `R_PATH_TOUCH` | 同 path prefix `path_failures` ≥2 | **path_split** | 收紧 allowed_paths / 拆 claim |
| `R_ACCEPT_FLAP` | `error_code`∈{ACCEPTANCE_FAILED,ACCEPTANCE_MISSING} 累计 ≥2（window=3 waves） | **recovery** | retry_same_claim + 加强 cold-start 验收指针 |
| `R_OPEN_Q` | 本波 outcome 中 `open_questions` 非空 ≥1 | **recovery** | escalate 或写入下一 L0 非目标/红线 |
| `R_PARALLEL_FRICTION` | 本波 `lease_conflict_notes` ≥1 或 `serial_reason` 非空且存在 failed | **path_split** | 扩大串行组、合并 claim |
| `R_SUCCESS_PATTERN` | 本波 claims 全 `passed` 且 `parallel_groups.length`≥2 且 notes=0 | **decomposition** | 固化成功并行切分；confidence 封顶 **low** |

- 同一 close 对同一 `rule_id` + 归一化 key **去重**  
- confidence：样本 ≥3 → high；=2 → medium；=1 → low（`R_SUCCESS_PATTERN` 恒 low）  
- proposal_id：`p_` + 前 8 位 sha256(`rule_id|key|source_wave_id`)；冲突则追加 `_2`…  

### 3.1 LLM 草案（完整功能 should）

- skill 可在 close 后调用宿主 LLM 润色 `body`，但 **必须** 保留 `rule_id` 与 `evidence_refs`  
- CLI **不**内嵌 LLM API；可选 `homer-meta propose --from-report <wave> --llm-body <file>` 合并  
- v1 测试不依赖外网 LLM  

## 4. Playbook

路径：`.homer-meta/playbooks/<id>.json`

| 字段 | 必填 | 说明 |
|------|------|------|
| `schema_version` | yes | 1 |
| `playbook_id` | yes | |
| `status` | yes | `active` \| `retired` |
| `kind` | yes | 同 proposal |
| `title` | yes | |
| `body` | yes | |
| `source_proposal_id` | no | |
| `promoted_at` | yes | |
| `promoted_by` | yes | 默认 `human` |
| `priority` | yes | int，默认 100；越大越优先 |
| `tags` | no | string[] |

### 4.1 Promote / Reject

```text
homer-meta promote --proposal <id> [--playbook-id <id>] [--promoted-by <name>] [--priority N]
homer-meta reject --proposal <id> [--reason <text>]
```

- promote：proposal → `promoted`；新建 playbook `active`  
- reject：proposal → `rejected`  
- 已终态 proposal 再操作 → 错误 `PROPOSAL_NOT_OPEN`  
- `retire`：`homer-meta playbook retire --id <id>` → status retired，不再进 brief  

## 5. Stats 与指标衔接

- M1：`failure_class` 跨 wave 重复 → R_REPEAT_FAIL + report.repeat_rate  
- M2：parallel friction 计数 → R_PARALLEL_FRICTION  
- M3：recovery_action 分布与失败后最终 passed 比例  
- M5 护栏：`proposals_promoted / proposals_total` 写入 global（close 时更新）  

## 6. 验收

- [ ] close 至少可触发规则引擎（fixture 可稳定触发 ≥3 条 rule）  
- [ ] proposal 不自动变 playbook  
- [ ] promote 后 prepare 可见  
- [ ] reject / retire 行为正确  
- [ ] stats 累计合理：同 claim_id 重录 outcome **不双计**——因 **v1 全量重算**，以 outcomes 目录现态为准  

### 6.1 Stats 全量重算（锁死）

**v1 must：** `wave close` 与 `homer-meta stats rebuild` 从 **全部 outcomes + 全部 waves（含 events / lease_conflict_notes）+ proposals/playbooks 计数** 重算 `stats/*`，不依赖脆弱增量。  
`record-outcome` / `record-event` **不要求**维护增量正确性；close/rebuild 为准。  
**v1 不**要求 `content_fingerprint`（schema optional 遗留，实现可忽略）。
