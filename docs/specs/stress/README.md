# Homer Stress Test Specs — Index

> **Version:** v1.1  
> **Date:** 2026-08-05  
> **依据:** Gate C（`07-testing.md`）、产品共识、MAST/多 agent 压测调研  
> **范围:** 控制面 + skill 协议的确定性/半确定性压测  
> **明确不在范围:** 真宿主 nightly dogfood、真实 Grok/Kimi 在线长程 e2e  
> **Oracle:** v1.0 REVISE → v1.1 已应用 P0/P1  

Homer 压测验证的是 **契约机 + 租约 + 门禁在恶意、并发、损坏、脚本假 agent 下仍 fail-closed**，不是模型智力。

## 与 Gate C 的关系

| 套件 | 规格 | CI 角色 |
|------|------|---------|
| **Gate C** | [`../07-testing.md`](../07-testing.md) | PR **必绿**（已实现主体） |
| **Stress Suite S** | 本目录 | PR **全量**必绿（随 `npm test` / `test:stress`）；真宿主 dogfood 仍排除；见 [09-acceptance-ci.md](./09-acceptance-ci.md) |

Stress **不替代** Gate C；在其上增加竞态、进程 CLI、脚本 agent、chaos、scale。

## 模块一览

| 文件 | 内容 |
|------|------|
| [00-overview.md](./00-overview.md) | 目标、分层、危害目录、实施顺序 |
| [01-metrics.md](./01-metrics.md) | FAR/FRR、冲突拒绝率、延迟、代理成本 |
| [02-fixtures.md](./02-fixtures.md) | 磁盘 fixture 布局与命名 |
| [03-cli-process.md](./03-cli-process.md) | 子进程 `bin/homer.js`  harness |
| [04-concurrency.md](./04-concurrency.md) | 多进程/并发 claim 竞态 |
| [05-chaos.md](./05-chaos.md) | 板损坏、中断、半写 |
| [06-scripted-agents.md](./06-scripted-agents.md) | 假 agent 人设（好/坏）协议压测 |
| [07-scale.md](./07-scale.md) | 大量 claim、大 path 集、budget 边界 |
| [08-skill-content.md](./08-skill-content.md) | skill 结构/内容/安装一致性（无 LLM） |
| [09-acceptance-ci.md](./09-acceptance-ci.md) | npm scripts、CI 矩阵、DoD |

## 阅读顺序

1. `00-overview` → `01-metrics`  
2. `02-fixtures` → `03-cli-process`  
3. `04-concurrency` → `05-chaos` → `07-scale`  
4. `06-scripted-agents` → `08-skill-content`  
5. `09-acceptance-ci`  

## 版本

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿：落实 stress 设计（除 nightly dogfood） |
| v1.1 | 2026-08-05 | Oracle REVISE→P0/P1：互斥 must、A' only、race oracle、诚实洞锁定 |
