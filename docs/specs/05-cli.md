# Module 05 — CLI Surface — Spec v1.1

> 日期: 2026-08-05  
> 包名: `@pelec/homer`  
> Binary: `homer`  

---

## 摘要

定义 v1 全部子命令、参数、退出码与输出约定。Homer **不**调用 LLM、**不** spawn 宿主 subagent。

## 1. 全局

```text
homer [--root <path>] [--json] <command> ...
```

| 全局选项 | 说明 |
|----------|------|
| `--root` | 仓库根；默认自动发现或 cwd |
| `--json` | 机器可读 JSON 到 stdout；人读信息可走 stderr |

### 1.1 退出码

| Code | 含义 |
|------|------|
| 0 | 成功 |
| 1 | 通用失败 / 校验失败 / 门禁拒绝 |
| 2 | 用法错误 |
| 3 | 未找到仓库 / 未 init |
| 4 | 状态冲突（如未 freeze、claim 冲突） |

## 2. 命令

### 2.1 `homer version`

- 打印 semver（来自 package.json）。  
- 退出 0。

### 2.2 `homer init`

```text
homer init [--hosts agents|grok|kimi,...] [--force]
# default hosts: agents (writes .agents/skills only)
```

- 创建 `.homer/` 布局（01）与 draft 模板（02）。  
- 按 06 安装 skills。  
- 已存在且无 `--force` → 不覆盖用户契约版本目录与已改 draft；skills：无 force 时跳过已存在 skill 文件。  
- 退出：0 成功；1 写盘/安装失败；2 参数错误。  
  （code 3 仅用于「其它命令找不到仓库 / 未 init」。）

### 2.3 `homer freeze`

```text
homer freeze [--draft <dir>] [--approved-by <name>]
```

- 见 02。  
- 成功打印 version id。  
- 失败 1。

### 2.4 `homer status`

```text
homer status
```

输出：

- current contract version 或 UNFROZEN  
- active claims 列表（id, paths, owner）  
- 最近 evidence 摘要（optional）  

### 2.5 `homer claim`

```text
homer claim --paths <p1,p2,...> --owner <id> [--id <claim-id>]
homer claim --from <file.json>
```

- 见 03。  
- 冲突 → 退出 4。  
- 未 freeze → 退出 4。

### 2.6 `homer release`

```text
homer release <claim-id> [--status released|failed]
```

- 默认 status=released。  
- 完成态由 `gate` 成功写入 `completed`（见 03/04）。  
- 幂等：见 03 §3.2。

### 2.7 `homer validate`

```text
homer validate [--contract] [--claim <id>] [--evidence <id>] [--all]
```

- 默认 `--all`：草稿或 current 契约 + 全部 claims/evidence schema。  
- 不执行业务测试命令。  
- 任一失败 → 1。  
- return schema 失败时消息应含 Ajv 路径与 **常见 fix hint**（如 exit_code 须为 integer、禁止 additional properties）。

### 2.8 `homer evidence init`

```text
homer evidence init --claim <id> [--force]
```

- 为 active claim 写入 `.homer/evidence/<id>/return.json` 合法骨架（见 04 §2.3）。  
- 未 freeze / claim 不存在 / 非 active → 失败（`UNFROZEN` / `CLAIM_NOT_FOUND` / `CLAIM_NOT_ACTIVE`）。  
- 已存在且无 `--force` → 1（不覆盖）。  
- 成功 → 0；打印路径。  
- **不**跑测试；默认 `exit_code: 1` 占位。

### 2.9 `homer gate`

```text
homer gate --claim <id> [--allow-open-questions]
```

- 见 04 §3。  
- 拒绝 → 1。  
- return / claim / current 的 `contract_version` 不一致 → **`VERSION_MISMATCH`**（exit 1）。  
- 成功 → **必须** `status=completed` + `updated_at`；stdout 打印 OK。

## 3. 输出格式

人读示例：

```text
OK freeze version=v001
FAIL gate: path src/secret.ts not allowed by claim
```

JSON 示例：

```json
{ "ok": false, "code": "PATH_NOT_ALLOWED", "details": { "path": "src/secret.ts" } }
```

错误码字符串稳定集合（实现维护 enum）：  
`UNFROZEN`, `L0_INVALID`, `L1_INVALID`, `CLAIM_CONFLICT`, `SINGLE_OWNER_CONFLICT`, `BUDGET_EXCEEDED`, `CLAIM_EXISTS`, `CLAIM_NOT_ACTIVE`, `CLAIM_NOT_FOUND`, `PATH_NOT_ALLOWED`, `FORBIDDEN_TOUCHED`, `EVIDENCE_MISSING`, `ACCEPTANCE_MISSING`, `ACCEPTANCE_FAILED`, `ACCEPTANCE_DUP`, `OPEN_QUESTIONS`, `SCHEMA_INVALID`, `VERSION_MISMATCH`, `NOT_INITIALIZED`.

## 4. 验收

- [ ] 全部命令（含 `evidence init`）存在且 `--help`  
- [ ] 退出码符合表  
- [ ] `--json` 失败时仍有稳定 code 字段  
- [ ] gate 成功后 claim 为 completed  

## 5. 不在范围

- `spawn`, `packet`, `daemon`, `tui`, `claim --complete`  
- 自动填真实测试结果  

## 6. 版本变更

| Ver | Note |
|-----|------|
| v1.2 | `evidence init`；`VERSION_MISMATCH`；schema fix hints |
| v1.0 | 初稿 |
| v1.1 | Oracle：init 退出码、gate 必 completed、错误码扩展 | 
