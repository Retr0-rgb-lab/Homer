# Module 01 — Blackboard (`.homer/`) — Spec v1.1

> 日期: 2026-08-05  
> 依据: 知识库 `架构与协议.md`  
> 关联: 02-contract, 03-claim-lease, 04-packet-evidence, schemas/current.schema.json  

---

## 摘要

定义仓库内共享真相目录 `.homer/` 的布局、指针与读写约定。所有 CLI 命令以仓库根（含 `.homer/` 或待 init）为工作上下文。

## 1. 现状

无运行时目录；仅文档描述。

## 2. 目录布局（规范）

```text
.homer/
  README.md                 # 短说明（init 生成）
  config.json               # 项目配置
  contracts/
    current.json            # 指针：{ "version": "v001", "frozen_at": "..." }
    v001/
      L0.md
      L1.json
      meta.json
    v002/
      ...
  claims/
    <claim-id>.json
  packets/
    <claim-id>/
      cold-start.json       # 或 cold-start.md；v1 优先 JSON
  evidence/
    <claim-id>/
      return.json           # 回传元数据（必填）
      # 可选: tests.log, patch.diff 引用
  status.json               # 可选缓存；可用 `homer status` 实时聚合
```

### 2.1 `config.json`

```json
{
  "schema_version": 1,
  "hosts": ["grok", "kimi"],
  "default_host": "grok",
  "path_match": "glob"
}
```

- `path_match`: v1 固定 `"glob"`（见 03）。  
- `hosts`: init 时写入的适配列表。

### 2.2 `contracts/current.json`

```json
{
  "version": "v001",
  "frozen_at": "2026-08-05T12:00:00.000Z",
  "approved_by": "human"
}
```

- **无 current 或文件缺失** ⇒ 视为 **未冻结**。  
- `version` 必须对应 `contracts/<version>/` 目录存在且含 L0.md、L1.json、meta.json。

### 2.3 路径解析

- 仓库根：从 cwd 向上查找含 `.homer/` 的目录；若 `homer init` 则在 cwd 创建。  
- 所有相对路径（claim allowed 等）相对 **仓库根**，使用 POSIX 风格存储（`src/foo.ts`），Windows 上比较前规范化。

## 3. 读写规则

| 角色 | 可读 | 可写 |
|------|------|------|
| 主 agent / 人 | 全部 | contracts 草稿、freeze 前文件、经 CLI 的 claims/evidence |
| 实现 sub | current 契约、本 claim、本 packet | 仅经约定写入 evidence 与业务代码（业务代码在仓库，非 `.homer` 业务树） |
| CLI | 全部 | 按命令语义原子更新 |

**实现 sub 禁止** 修改 `contracts/current.json` 或创建新契约版本（只能升级流程由主 agent + 人）。

## 4. 原子性

- 写 claim/current 使用 write-temp + rename。  
- `freeze` 先写版本目录完整文件，再写 `current.json`。

## 5. 验收

- [ ] `init` 后布局符合本文件 §2  
- [ ] 无 `current.json` 时 `claim`/`gate` 行为符合 05（拒绝或明确错误）  
- [ ] 路径规范化在 Win/Unix 测试通过  

## 6. 不在范围

- 多仓库 stores（OpenSpec 式跨仓）  
- 加密黑板  
