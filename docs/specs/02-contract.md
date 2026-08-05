# Module 02 — Contract L0/L1 & Freeze — Spec v1.1

> 日期: 2026-08-05  
> 关联: schemas/l1.schema.json, schemas/contract-meta.schema.json, schemas/current.schema.json  

---

## 摘要

定义人批面 L0、机读 L1、freeze 前置条件与版本目录内容。实现 sub 只在 **已冻结** 契约下工作。

## 1. L0（`L0.md`）

### 1.1 必需标题（ATX `##`，中英文键名二选一集合，v1 以中文为准）

必须全部出现：

1. `## 目标`  
2. `## 非目标`  
3. `## 关键决策`  
4. `## 红线`  
5. `## 验收一句话`  
6. `## 将 spawn 谁`  

每个 section body 去掉空白后 **非空**。

### 1.2 长度建议（soft → warn；hard optional）

- Soft：全文 ≤ 80 行或 ≤ 4000 字符；超出 `freeze` **警告**但仍可 `--force`（v1：默认 warn only，不 fail，避免误伤）。  
- 缺槽位 / 空 body ⇒ **freeze fail**（不可 force 跳过，除非 `--allow-incomplete` 仅测试用且默认关闭）。

### 1.3 人批语义

- CLI **不**验证「人是否真的看过」；由 skill 流程与 `meta.approved_by` 记录。  
- `meta.approved_by` 默认 `"human"`；可用 flag 写入。

## 2. L1（`L1.json`）

符合 `schemas/l1.schema.json`。逻辑字段：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `schema_version` | number | yes | 1 |
| `version` | string | yes | 与目录名一致，如 `v001` |
| `title` | string | yes | 短标题 |
| `interfaces` | array | yes | 可空数组；项含 `name`, `signature` 或 `path`+`note` |
| `acceptance` | array | yes | 至少 1 项；`{ "id", "command", "expect": { "exit_code"?: number } }` |
| `allowed_paths` | string[] | yes | glob，相对仓库根；至少 1 个或 `["**/*"]` 显式 |
| `forbidden_paths` | string[] | yes | 可空数组 |
| `single_owner_paths` | string[] | yes | 可空；锁文件/共享类型等 |
| `budget` | object | no | `{ "max_claims"?: number }` |
| `stop_conditions` | string[] | no | 自然语言停止条件 |
| `notes` | string | no | |

### 2.1 路径规则

- forbidden 与 allowed 可重叠时，**forbidden 优先**（该路径不可写）。  
- `single_owner_paths` 中的路径若被 claim，全局仅一个 active claim 可包含。  
- claim 的 allowed 必须 ⊆ 规范化后的 L1 可写集合（allowed − forbidden）。

### 2.2 L0/L1 一致性（v1 最小）

v1 自动检查：

1. 落盘后 `L1.version` === 目录名 === `meta.version` === `current.version`（由 freeze **强制写入**，不信任草稿 version）  
2. L0 六槽位存在  
3. L1 schema valid（落盘后）  
4. **不**做深度 NLP 一致性；skill 负责内容对齐  

## 3. `meta.json`

```json
{
  "schema_version": 1,
  "version": "v001",
  "frozen_at": "ISO-8601",
  "approved_by": "human",
  "tool_version": "homer x.y.z"
}
```

## 4. Freeze 流程

1. 读取草稿：默认 `.homer/contracts/_draft/L0.md` + `_draft/L1.json`（或 `--draft`）。  
2. Validate L0 六槽位 + L1 **除 version 对齐外** 的 schema（草稿 `version` 可缺省或任意占位）。  
3. 分配 `version`：`v` + 至少 3 位十进制零填，扫描 `contracts/v*/` 取 max+1（首个 `v001`）。  
4. **写入前强制改写**：`L1.version = version`；构建 `meta.json`（`version`、`frozen_at`、`approved_by`、`tool_version`）。  
5. 写入 `contracts/<version>/{L0.md,L1.json,meta.json}`（完整后再改指针）。  
6. 写 `current.json`：`{ "version", "frozen_at", "approved_by" }`（见 `schemas/current.schema.json`）。  
7. **Supersede active claims（必须）**：将所有 `status=active` 的 claim 原子更新为 `status=released`，并写入 `note`（或字段 `release_reason`）=`contract_superseded`，`updated_at=now`。保留文件供审计。旧 claim 不得再占用 lease；不得对已 supersede 的 claim 再 `gate` 成功。  
8. 新波次必须基于 **新 current** 重新 `claim`。

### 4.1 草稿初始化

`homer init` 创建示例 `_draft/L0.md` 与 `_draft/L1.json` 模板。

## 5. 验收

- [ ] 缺任一 L0 槽位 → freeze 非 0  
- [ ] 非法 L1 → freeze 非 0  
- [ ] 成功 freeze 后 current 指向新版本  
- [ ] 二次 freeze 产生 v002 且不覆盖 v001  
- [ ] 草稿 L1.version 与目标不一致时 freeze 仍成功且落盘 version 正确  
- [ ] freeze 后原 active claims 均为 released（`contract_superseded`）  

## 6. 不在范围

- 活契约自动合并  
- GUI 批核  

## 7. 版本变更

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：freeze 改写 version；supersede claims | 
