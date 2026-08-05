# Homer Specs Index

> **Version:** v1.1  
> **Date:** 2026-08-05  
> **License:** MIT  
> **Authority:** Product consensus in `docs/知识库/` + this directory  
> **Repo:** https://github.com/Retr0-rgb-lab/Homer  
> **Oracle:** v1.0 reviewed → REVISE → v1.1 applied  

Homer 是把 coding agents 在长程任务里用契约与门禁连接起来的控制面。

本目录为 **v1 实现规格**（分模块）。实现必须以本目录 + 知识库共识为准。

## 模块一览

| 文件 | 模块 | 说明 |
|------|------|------|
| [00-overview.md](./00-overview.md) | 总览 | SPE 总 spec：摘要、现状、实施顺序、验收、范围外 |
| [01-blackboard.md](./01-blackboard.md) | 黑板 | `.homer/` 目录布局与状态指针 |
| [02-contract.md](./02-contract.md) | 契约 | L0 槽位、L1 字段、freeze 规则 |
| [03-claim-lease.md](./03-claim-lease.md) | Lease | claim/release 与路径冲突算法 |
| [04-packet-evidence.md](./04-packet-evidence.md) | 交接 | 冷启动包与回传 evidence |
| [05-cli.md](./05-cli.md) | CLI | 命令面、退出码、I/O |
| [06-init-hosts.md](./06-init-hosts.md) | 宿主 | init、skills、能力矩阵 |
| [07-testing.md](./07-testing.md) | 测试 | 门槛 C、fixture、CI |
| [stress/](./stress/) | **压测 Suite S** | 并发/chaos/假 agent/scale/进程 CLI（**不含** nightly dogfood） |
| [meta/](./meta/) | **Homer-meta** | 可选伴生元层：outcome/wave/brief/stats/proposals/playbooks |
| [meta/stress/](./meta/stress/) | **Suite MS** | 带 meta 压测（双 CLI / 外环 / 不重复 lease） |
| [schemas/](./schemas/) | JSON Schema | 机读 schema 草案 |

### Stress 子模块（`stress/`）

| 文件 | 说明 |
|------|------|
| [stress/README.md](./stress/README.md) | 压测索引 |
| [stress/00-overview.md](./stress/00-overview.md) | 目标、危害目录、波浪 |
| [stress/01-metrics.md](./stress/01-metrics.md) | FAR/FRR、租约、延迟 |
| [stress/02-fixtures.md](./stress/02-fixtures.md) | 磁盘 fixture |
| [stress/03-cli-process.md](./stress/03-cli-process.md) | 子进程 harness |
| [stress/04-concurrency.md](./stress/04-concurrency.md) | claim 竞态 |
| [stress/05-chaos.md](./stress/05-chaos.md) | 板损坏/中断 |
| [stress/06-scripted-agents.md](./stress/06-scripted-agents.md) | 脚本假 agent |
| [stress/07-scale.md](./stress/07-scale.md) | 数量级与 budget |
| [stress/08-skill-content.md](./stress/08-skill-content.md) | skill 内容与 init 保真 |
| [stress/09-acceptance-ci.md](./stress/09-acceptance-ci.md) | scripts、CI、DoD |

## 实现语言与包

| 项 | 值 |
|----|-----|
| Language | TypeScript, Node.js ≥ 20 |
| Package name (locked for v1) | `@retr0-rgb-lab/homer` |
| Binary | `homer` |
| License | MIT |

## 阅读顺序（实现者）

1. `00-overview.md`  
2. `01` → `02` → `03` → `04`  
3. `05-cli.md`  
4. `06-init-hosts.md`  
5. `07-testing.md`  
6. `stress/*`（压测 Suite S，在 Gate C 之后实现）  
7. `meta/*`（Homer-meta 伴生元层；不修改 Homer gate 语义）  
8. `schemas/*`  

## 版本

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿，来自 grilling + 知识库 |
| v1.1 | 2026-08-05 | Oracle 修复 P0：freeze supersede、version 改写、glob a–l、gate 状态机、budget |
| v1.2 | 2026-08-05 | 新增 `stress/` 压测规格（除 nightly dogfood） |
| v1.3 | 2026-08-05 | Stress Suite S Oracle v1.1 + claim 互斥 v1.2 |
| v1.4 | 2026-08-05 | 新增 `meta/` Homer-meta 规格（v1.0） |
| v1.5 | 2026-08-05 | Homer-meta Oracle v1.1（gate-fail/record-event/schema） |
| v1.6 | 2026-08-05 | 新增 `meta/stress/` Suite MS 压测规格 v1.0 |
| v1.7 | 2026-08-05 | Suite MS Oracle v1.1（RMW/ROOT/诚实洞） |
