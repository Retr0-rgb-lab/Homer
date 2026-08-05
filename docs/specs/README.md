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
| [schemas/](./schemas/) | JSON Schema | 机读 schema 草案 |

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
6. `schemas/*`  

## 版本

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿，来自 grilling + 知识库 |
| v1.1 | 2026-08-05 | Oracle 修复 P0：freeze supersede、version 改写、glob a–l、gate 状态机、budget |
