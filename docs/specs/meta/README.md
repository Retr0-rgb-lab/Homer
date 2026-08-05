# Homer-meta Specs Index

> **Version:** v1.1  
> **Date:** 2026-08-05  
> **Oracle:** v1.0 REVISE → v1.1 applied  
> **License:** MIT  
> **Authority:** Product grilling (meta layer) + this directory  
> **Repo:** https://github.com/Retr0-rgb-lab/Homer  
> **Companion to:** `docs/specs/` (Homer control plane v1)  

## 定位

**Homer-meta** 是 Homer **之上**的可选伴生元层（松耦合 O）：

- **只读** `.homer/`（claims / evidence / gate 终态）
- **只写** `.homer-meta/`（outcome、wave、brief、stats、proposals、playbooks）
- **不**修改 freeze / lease / gate 语义
- **不**在实现 sub 之间引入 peer 协商

目标：从执行反馈改进 **下一波派发**（D1 分解 · D2 路径切分 · D5 失败恢复），而非再造聊天编排框架。

## 模块一览

| 文件 | 模块 | 说明 |
|------|------|------|
| [00-overview.md](./00-overview.md) | 总览 | 摘要、架构、实施波浪、验收、范围外 |
| [01-board-layout.md](./01-board-layout.md) | 黑板 | `.homer-meta/` 目录与 config |
| [02-outcome-wave.md](./02-outcome-wave.md) | Outcome / Wave | claim 级 outcome、wave open/close |
| [03-brief-prepare.md](./03-brief-prepare.md) | Brief | `prepare`、planner brief、哈希绑定 |
| [04-stats-proposals.md](./04-stats-proposals.md) | 分档 C2 | stats / proposals / promote / playbooks |
| [05-cli.md](./05-cli.md) | CLI | `homer-meta` 命令面 |
| [06-skills.md](./06-skills.md) | Skills | 主 agent 元认知义务与模板 |
| [07-metrics-testing.md](./07-metrics-testing.md) | 指标与测试 | M1–M3 主指标、护栏、门槛 |
| [stress/](./stress/) | **Suite MS** | 带 meta 的压测：双 CLI、并发、chaos、环污染、scale（不含 dogfood） |
| [schemas/](./schemas/) | JSON Schema | 机读 schema |

## 产品决策（grilling 锁定）

| 决策 | 值 |
|------|-----|
| 架构 | **B** 元层在 Homer 之上 |
| Action space | **D1** 分解 · **D2** 路径切分 · **D5** 恢复 |
| 写回治理 | **C2** stats+proposals 自动；playbook 须 **promote** 人批 |
| 记忆作用域 | **R** 仅本仓 `.homer-meta/` |
| 学习粒度 | **M** claim outcome + wave 末聚合 |
| Wave 一等公民 | **D** 元层约定 + `validate` 弱强制 |
| 注入 | **H** skill 义务 + `prepare` brief + open 记哈希 |
| CLI | **T** 独立 bin `homer-meta` |
| 耦合 | **O** 松耦合可选伴生 |
| 主指标 | **M1/M2/M3**；过程指标仅护栏 |

## 包与二进制

| 项 | 值 |
|----|-----|
| 仓库 | 与 Homer 同 monorepo（`feat` 分支可合入） |
| Package | 同 `@retr0-rgb-lab/homer` **增加** bin（或后续拆 `@retr0-rgb-lab/homer-meta`；v1 同包双 bin） |
| Binary | `homer-meta` |
| Language | TypeScript, Node ≥ 20 |
| Homer 依赖 | 运行时 **只读** 文件系统上的 `.homer/`；**不** import 改写 Homer gate 逻辑 |

## 阅读顺序

1. `00-overview.md`  
2. `01` → `02` → `03` → `04`  
3. `05-cli.md` → `06-skills.md`  
4. `07-metrics-testing.md`  
5. `stress/*`（Suite MS，实现 Meta 后压测）  
6. `schemas/*`  

## 与 Homer 的边界

```text
┌─────────────────────────────────────────┐
│  Host main agent (skills)               │
│   homer-orchestrate + homer-meta skill  │
└────────────┬───────────────┬────────────┘
             │ write/read    │ write/read
             ▼               ▼
      ┌────────────┐  ┌─────────────────┐
      │  .homer/   │  │  .homer-meta/   │
      │  control   │  │  strategy meta  │
      └─────▲──────┘  └────────▲────────┘
            │ enforce          │ enforce
      ┌─────┴──────┐  ┌────────┴────────┐
      │   homer    │  │   homer-meta    │
      │ freeze/gate│  │ prepare/wave/…  │
      └────────────┘  └─────────────────┘
```

Homer 可单独使用。Meta 缺席时 Homer 行为 **不变**。
