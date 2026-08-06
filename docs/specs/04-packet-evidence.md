# Module 04 — Packet & Evidence — Spec v1.1

> 日期: 2026-08-05  
> 关联: schemas/cold-start.schema.json, schemas/return.schema.json  

---

## 摘要

定义实现 sub 的冷启动包（制品 B 入）与回传包（制品 B 出）。v1 CLI **不**强制 `packet` 子命令；提供 **validate/gate** 校验 evidence 结构。Skill 可手写 JSON 到约定路径。

## 1. 冷启动包

路径：`.homer/packets/<claim-id>/cold-start.json`

| 字段 | 必填 | 说明 |
|------|------|------|
| `schema_version` | yes | 1 |
| `claim_id` | yes | |
| `contract_version` | yes | 须 = current |
| `l0_summary` | yes | 一行或短摘要；长度 ≤ 500（JS 字符串 `.length`，与 schema maxLength 一致） |
| `l1_slice` | yes | 对象：至少含 `acceptance_ids`；可选 interfaces 子集 |
| `allowed_paths` | yes | 与 claim 一致 |
| `forbidden_paths` | yes | |
| `budget` | no | |
| `stop_conditions` | no | |
| `pointers` | no | `{ "files": [], "symbols": [] }` |
| `transcript` | **禁止** | 若存在非空 transcript 字段 → validate **失败** |

主 agent/skill 负责生成；CLI `validate` 可扫描 packets。

## 2. 回传包

路径：`.homer/evidence/<claim-id>/return.json`

| 字段 | 必填 | 说明 |
|------|------|------|
| `schema_version` | yes | 1 |
| `claim_id` | yes | |
| `contract_version` | yes | 须 = claim.contract_version = current |
| `files_touched` | yes | 相对仓库根；**允许空数组**（未改业务文件时） |
| `patch_ref` | no | 如 git sha 或 diff 相对路径 |
| `evidence` | yes | 见下 |
| `decisions` | yes | string[]，可空但字段必须存在 |
| `open_questions` | yes | string[]，可空；非空表示需升级 |

### 2.1 `evidence` 对象

```json
{
  "commands": [
    {
      "id": "acc-1",
      "command": "npm test",
      "exit_code": 0,
      "logged_at": "ISO-8601",
      "stdout": "optional short log snippet",
      "stderr": "optional",
      "duration_ms": 1234
    }
  ]
}
```

| command 字段 | 必填 | 说明 |
|--------------|------|------|
| `id` | yes | 须匹配 L1.acceptance.id |
| `command` | yes | 实际执行的命令字符串 |
| `exit_code` | yes | **integer**（禁止字符串 `"0"`） |
| `logged_at` | yes | 建议 ISO-8601 |
| `stdout` | no | 短摘要；勿塞巨型日志 |
| `stderr` | no | 同上 |
| `duration_ms` | no | number |

- 顶层 return 与 `evidence` 对象仍 **`additionalProperties: false`**（禁止随意 `summary` / `status` 等）。  
- command 项仅允许上表字段；其它键 → `SCHEMA_INVALID`。

规则：

- 使用 **current** L1.acceptance（gate 时 contract 已对齐 current）。  
- 每个 acceptance.id 在 `evidence.commands` 中 **恰好一次**（id 匹配，不要求 command 字符串全等）。  
- `exit_code` 与 `expect.exit_code` 比较；**缺省 expect.exit_code = 0**。  
- acceptance 列表或 evidence 中 id 重复 → fail（`ACCEPTANCE_DUP`）。  
- v1 **不**自动代跑测试；只校验已记录结果。  
- **contract_version** 与 claim / current 不一致 → gate **`VERSION_MISMATCH`**（不是 `SCHEMA_INVALID`）。  

### 2.3 Scaffold（CLI）

```text
homer evidence init --claim <id> [--force]
```

- 路径：`.homer/evidence/<id>/return.json`  
- 从 **current** L1.acceptance + claim 生成合法骨架：每个 acceptance id 一条 command；**默认 `exit_code: 1`**（须实测后改写真实码，禁止当绿用）；`files_touched`/`decisions`/`open_questions` 默认 `[]`。  
- 文件已存在且无 `--force` → 失败不覆盖。  
- 详见 `05-cli.md`。

### 2.2 路径门禁输入

`gate` 使用 `files_touched`：

- 每个路径必须被 claim.allowed 的某模式 `match`  
- 不得被 claim.forbidden ∪ L1.forbidden `match`  
- **v1 must：** `files_touched` 全量检查  
- **v1 should：** 解析 `patch_ref` diff 并入路径检查  

**已知限制（v1）：** gate 不扫描工作区/git；仅信任 `files_touched`。省略已写路径可绕过路径门禁——skill 契约与反回归文档必须写明。

## 3. Validate vs Gate

| | validate | gate |
|--|----------|------|
| schema | ✅ | ✅ |
| claim 存在 | ✅ | ✅ |
| claim.status | 任意可读 | **必须 `active`**（否则 `CLAIM_NOT_ACTIVE`） |
| 路径 ⊆ lease | 可选 | ✅ 必须 |
| acceptance | 可选 | ✅ 见 §2.1 |
| contract_version | 警告若 ≠ current | **必须** = claim = current |
| open_questions 非空 | 通过+提示 | **默认 fail**，除非 `--allow-open-questions` |
| 成功副作用 | 无 | **必须** claim.status → `completed` |

## 4. 验收

- [ ] 缺 return.json → gate fail  
- [ ] files_touched 越权 → gate fail  
- [ ] 缺 acceptance 对应 command id → gate fail  
- [ ] exit_code 非期望 → gate fail  
- [ ] 冷启动含 transcript 非空 → validate fail  
- [ ] gate 在 status=released 上失败  
- [ ] gate 成功后 status=completed  
- [ ] open_questions 默认 fail  

## 5. 不在范围

- 自动跑测试并填充真实 exit_code（scaffold 只给骨架）  
- `homer packet` 生成器（v1.1+）  
- 基于 git status 的强制路径审计  
- 静默 coerce / 缺省补全 `decisions`/`open_questions`  

## 6. 版本变更

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：gate 状态机、acceptance id 规则、files_touched 诚实限制 |
| v1.2 | command 可选 stdout/stderr/duration_ms；VERSION_MISMATCH；`evidence init` scaffold |