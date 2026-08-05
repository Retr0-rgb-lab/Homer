# Homer-meta Stress Specs — Index (Suite MS)

> **Version:** v1.1  
> **Date:** 2026-08-05  
> **Oracle:** v1.0 REVISE → v1.1 applied  
> **依据:** Meta v1.1（`docs/specs/meta/`）、Homer Stress Suite S（`docs/specs/stress/`）、三路 subagent 调研  
> **范围:** 带 meta 的确定性/半确定性压测：双 CLI、`.homer-meta` 板、外环策略记忆  
> **明确不在范围:** 真宿主 nightly dogfood、真 LLM、跨仓全局库、改 Homer freeze/lease/gate 语义  

## 与其它套件的关系

| 套件 | 规格 | 测什么 | CI |
|------|------|--------|-----|
| **Gate C** | `docs/specs/07-testing.md` | Homer 控制面正确性 | PR 必绿 |
| **Suite S** | `docs/specs/stress/` | Homer 并发/chaos/scale/假 agent | PR 必绿 |
| **Meta-C** | `docs/specs/meta/07-metrics-testing.md` | meta 功能 + E1–E7 坏人剧本 | 已随 `npm test` |
| **Suite MS（本目录）** | `docs/specs/meta/stress/` | **外环 + 双板 + 规模/竞态/污染** | 实现后 PR 必绿（见 **12-acceptance-ci**） |

**原则：** Suite MS **不重复** 测 lease 唯一 / gate FAR；**只**压 meta 可强制边界，对 `.homer` 播种/只读消费。

## 模块一览

| 文件 | 层 ID | 说明 |
|------|-------|------|
| [00-overview.md](./00-overview.md) | — | 目标、危害目录 HM-*、平面、实施波浪 |
| [01-metrics.md](./01-metrics.md) | — | 压力下 M1–M3、silent_corruption、race 文档化语义 |
| [02-fixtures.md](./02-fixtures.md) | MS-FIX | meta 磁盘 fixture + 叠加 Homer 播种 |
| [03-cli-process.md](./03-cli-process.md) | MS-CLI | 子进程 `homer-meta` 全命令矩阵 |
| [04-concurrency.md](./04-concurrency.md) | MS-RACE | 多进程写 `.homer-meta` |
| [05-chaos.md](./05-chaos.md) | MS-CHAOS | meta 板损坏 / ROOT_MISMATCH |
| [06-lifecycle.md](./06-lifecycle.md) | MS-LIFE | 晚到 outcome、多 open、双 close、空关 |
| [07-gate-capture.md](./07-gate-capture.md) | MS-GATE | gate JSON → record-outcome 捕获链 |
| [08-proposals-loop.md](./08-proposals-loop.md) | MS-LOOP | 提案洪水、反馈污染、C2 promote |
| [09-scale.md](./09-scale.md) | MS-SCALE | 大量 outcome/wave/prefix |
| [10-coupled-loop.md](./10-coupled-loop.md) | MS-COUPLED | 双 bin 集成 + 无 meta 时 Homer 回归 |
| [11-skill-content.md](./11-skill-content.md) | MS-SKILL | meta skill / orchestrate 交叉引用 |
| [12-acceptance-ci.md](./12-acceptance-ci.md) | — | scripts、CI、DoD |

## 阅读顺序

1. `00` → `01`  
2. `02` → `03`  
3. `04` → `05` → `06`  
4. `07` → `08` → `10`（耦合与闭环）  
5. `09` → `11` → `12`  

## 版本

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿：调研三路 + 对齐 Suite S 形状 |
| v1.1 | 2026-08-05 | Oracle REVISE：RMW 并发 oracle 对齐、ROOT_MISMATCH 产品锚、退出码事实、与 Meta-C 边界 |
