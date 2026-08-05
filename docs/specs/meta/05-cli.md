# Module 05 — `homer-meta` CLI — Spec v1.1

> 日期: 2026-08-05  
> Binary: `homer-meta`  
> Package: `@retr0-rgb-lab/homer`（同包双 bin）  
> Oracle: v1.1 record-event / set-claims / from-cli-json / init --with-skills  

---

## 摘要

独立 CLI 表面，风格对齐 `homer`：全局 `--root` / `--json`，确定性、无 LLM 运行时依赖。

## 1. 全局

```text
homer-meta [--root <path>] [--json] <command> ...
```

### 1.1 退出码

| Code | 含义 |
|------|------|
| 0 | 成功 |
| 1 | 校验失败 / 业务拒绝 |
| 2 | 用法错误 |
| 3 | 未找到根 / 未 init-meta / ROOT_MISMATCH / 缺 .homer 当需要时 |
| 4 | 状态冲突（wave 非 open、proposal 非 proposed 等） |

### 1.2 错误码（JSON `code` 字段）

| Code | 典型 |
|------|------|
| `NOT_INITIALIZED` | 无 `.homer-meta` |
| `HOMER_NOT_FOUND` | 需要 `.homer` 但不存在 |
| `HOMER_UNFROZEN` | wave open 需要 freeze |
| `HOMER_CLAIM_MISSING` | record-outcome |
| `WAVE_NOT_FOUND` / `WAVE_NOT_OPEN` / `WAVE_EXISTS` | wave 状态 |
| `BRIEF_MISSING` / `BRIEF_HASH_MISMATCH` | brief |
| `PROPOSAL_NOT_FOUND` / `PROPOSAL_NOT_OPEN` | promote/reject |
| `PLAYBOOK_NOT_FOUND` | retire |
| `SCHEMA_INVALID` | 任意制品 |
| `ROOT_MISMATCH` | 01 |
| `VALIDATE_FAILED` | validate 聚合 |
| `USAGE` | 缺必填 flag（如 active claim 未给 gate-result） |
| `HOMER_CLI_JSON_INVALID` | `--from-cli-json` 无法解析或缺 `code` |

## 2. 命令一览

| 命令 | 职责 |
|------|------|
| `version` | 打印 package semver |
| `init` | 创建 `.homer-meta/`；可选 skills |
| `status` | 摘要 |
| `prepare` | 生成 brief |
| `wave open` | 开波 |
| `wave close` | 关波 + report + stats + proposals |
| `wave show` | 显示 wave + report |
| `wave set-claims` | open 波更新 planned_claims |
| `record-outcome` | 写 claim outcome |
| `record-event` | 写 wave 摩擦/事件（M2） |
| `propose` | 可选：从 report 再跑规则 / 合并外部 body |
| `promote` | proposal → playbook |
| `reject` | 拒绝 proposal |
| `playbook list\|retire` | 管理 playbook |
| `stats show\|rebuild` | 查看/重算 stats |
| `validate` | 弱强制全检 |
| `brief show` | 显示 brief |

### 2.1 `init`

```text
homer-meta init [--force] [--with-skills] [--hosts grok,kimi]
```

- 默认只建 `.homer-meta/`  
- `--with-skills`：安装 `homer-meta` skill，并 **patch** 已存在的 `homer-orchestrate` Optional 节（无则跳过并 warn）  

### 2.2 `prepare`

```text
homer-meta prepare [--wave-hint <text>] [--id <brief-id>]
```

### 2.3 `wave open`

```text
homer-meta wave open --id <wave-id> --brief-id <brief-id> \
  [--claims c1,c2] \
  [--decomposition <text>] \
  [--parallel <json-array-or-file>] \
  [--from-dispatch <file.json>]
```

- 校验 brief 存在并写入 `brief_hash`  
- 要求 Homer current freeze  

### 2.4 `wave close`

```text
homer-meta wave close --id <wave-id> [--abort]
```

### 2.5 `record-outcome`

```text
homer-meta record-outcome --claim <id> --wave <wave-id> \
  [--gate-result passed|failed|skipped|released] \
  [--error-code <CODE>] \
  [--failure-class <class>] \
  [--recovery-action <action>] \
  [--no-from-homer] \
  [--from-cli-json <file|-]
```

行为见 02 §1.4。

### 2.5.1 `record-event`

```text
homer-meta record-event --wave <wave-id> \
  --kind lease_conflict|budget|claim_exists|path_overlap_warn|other \
  [--error-code <CODE>] \
  [--paths p1,p2] \
  [--note <text>] \
  [--from-cli-json <file|-]
```

### 2.5.2 `wave set-claims`

```text
homer-meta wave set-claims --id <wave-id> --claims c1,c2 [--merge]
```

### 2.6 `validate`

```text
homer-meta validate [--wave <id>] [--strict]
```

### 2.7 `promote` / `reject`

见 04。

### 2.8 `status`

输出：meta config、open waves、proposal/playbook 计数、global stats 摘要、Homer current（若有）。

## 3. 实现布局（建议）

```text
src/meta/
  cli.ts
  errors.ts
  paths.ts
  board.ts
  schema.ts
  hash.ts
  stats.ts
  proposals.ts
  brief.ts
  wave.ts
  outcome.ts
  events.ts
  validate.ts
  commands/*.ts
bin/homer-meta.js
schemas/meta/*.json
```

可复用 Homer：`fsutil`、`paths` 规范化、root 发现（同时识别 `.homer-meta`）。

## 4. 与 package.json

```json
"bin": {
  "homer": "bin/homer.js",
  "homer-meta": "bin/homer-meta.js"
}
```

## 5. 验收

- [ ] 全部命令 `--help`（含 `record-event` / `wave set-claims`）  
- [ ] 退出码符合表  
- [ ] `--json` 稳定字段含 `ok` / `code`  
- [ ] 任何命令不写 `.homer/contracts`、不改 claim.status  
- [ ] 失败 gate 路径：fixture `--from-cli-json` → outcome.error_code 正确  
