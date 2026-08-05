# Module 01 — Meta Board (`.homer-meta/`) — Spec v1.1

> 日期: 2026-08-05  
> 关联: 00-overview, schemas/config.schema.json  

---

## 摘要

定义仓库内元层黑板 `.homer-meta/` 的布局、config、路径解析与读写角色。与 `.homer/` **并列**，互不嵌套。

## 1. 目录布局

```text
.homer-meta/
  README.md
  config.json
  outcomes/
    <claim-id>.json           # claim 级执行结果（02）
  waves/
    <wave-id>.json            # open 状态与 close 后终态（02）
    <wave-id>.report.json     # wave-report（可选合并进 wave 文件；v1 分文件）
  briefs/
    <brief-id>.json           # prepare 产物（03）
  stats/
    global.json               # 累计计数（04）
    by_error_code.json        # gate/meta 错误码频次
    by_path_prefix.json       # 路径前缀冲突/越权
  proposals/
    <proposal-id>.json        # C2 草稿，status=proposed|rejected
  playbooks/
    <playbook-id>.json        # 已 promote，status=active|retired
  dispatch_logs/              # 可选；也可内嵌 wave.open
    <wave-id>.json
```

### 1.1 初始化

`homer-meta init`：

- 创建上表目录与默认 `config.json`、`README.md`  
- **不**要求已 `homer init`（但 `record-outcome` / 依赖 claim 的命令需要 `.homer`）  
- 已存在且无 `--force`：不覆盖 config / playbooks / outcomes  

### 1.2 `config.json`

```json
{
  "schema_version": 1,
  "brief_max_playbooks": 10,
  "brief_recent_waves": 5,
  "proposal_ruleset": "default-v1",
  "path_prefix_depth": 2,
  "metrics": {
    "primary": ["M1", "M2", "M3"],
    "guardrails": ["M4", "M5"]
  }
}
```

| 字段 | 说明 |
|------|------|
| `brief_max_playbooks` | prepare 注入的 active playbook 上限 |
| `brief_recent_waves` | 注入最近 N 个 closed wave 摘要 |
| `proposal_ruleset` | 规则引擎版本 id |
| `metrics` | 主指标 / 护栏声明（文档化；report 必须输出 primary） |

## 2. 路径解析

- 仓库根：从 cwd 向上查找含 `.homer-meta/` **或** `.homer/` 的目录；`init` 在 cwd（或 `--root`）创建 `.homer-meta/`  
- 全局 flag：`--root <path>`（与 Homer 一致）  
- 所有相对路径 POSIX 风格，相对仓库根  

### 2.1 与 Homer 根一致性

若同时存在 `.homer/` 与 `.homer-meta/`，二者 **必须** 落在同一仓库根。若 `homer-meta` 解析到的根与 `.homer` 不一致 → 错误 `ROOT_MISMATCH`（exit 3）。

## 3. 读写规则

| 角色 | `.homer-meta` 读 | `.homer-meta` 写 | `.homer` 读 | `.homer` 写 |
|------|------------------|------------------|-------------|-------------|
| 主 agent / 人 | 全部 | 经 CLI / skill 约定 | 全部 | 仅经 `homer` |
| 实现 sub | **默认禁止**（不在 cold-start 塞 meta 全文） | 禁止 | 本 claim 相关 | evidence + 业务代码 |
| `homer-meta` CLI | 全部 | 其命令允许的路径 | 只读 claims/evidence/current | **禁止** |
| `homer` CLI | 不读 | 不写 | 现有行为 | 现有行为 |

## 4. Id 约定

| 实体 | Id 规则 |
|------|---------|
| `wave-id` | `^w[0-9]{3,}$` 或 `^[a-z][a-z0-9_-]{1,63}$`（实现默认 `w001` 自增） |
| `brief-id` | `b` + 紧凑时间或 ulid；文件名 = id |
| `proposal-id` | `p` + 自增或 hash8 |
| `playbook-id` | promote 时可沿用 proposal-id 或新 id |
| `claim-id` | **必须** 与 `.homer/claims/<id>.json` 一致 |

## 5. 原子写

与 Homer 一致：写 JSON 使用 temp + rename（复用 `fsutil` 或 meta 内同等实现）。禁止半写入污染 schema validate。

## 6. 验收

- [ ] `init` 创建完整布局  
- [ ] `--force` 行为符合 §1.1  
- [ ] ROOT_MISMATCH 可测  
- [ ] 实现 sub skill **不**要求写 `.homer-meta`  
