# Suite MS — Overview — Spec v1.1

> 日期: 2026-08-05  
> 前置: Homer 控制面 + Suite S 已绿；Homer-meta v1.1 已实现；Meta-C 已绿  
> Oracle: v1.0 REVISE → v1.1  

---

## 摘要

定义 **Suite MS（Meta Stress）**：在 Meta-C 与 Suite S 之上，用确定性手段压测 **Homer-meta 外环** 与 **Homer+meta 双 CLI 耦合**。覆盖 meta 板并发写、损坏、生命周期、gate 失败捕获、策略环污染、规模与 skill 协议。**不含**真模型 dogfood。

## 1. 目标 / 非目标

| 目标 | 非目标 |
|------|--------|
| 证明 `.homer-meta` 在恶意/并发/损坏下 fail-loud | 提升模型智力 |
| 证明 M1–M3 在压力下仍可解析、可文档化 | 用 LLM-as-judge 评策略质量 |
| 证明 C2：未 promote 的 proposal 不进 brief 生效路径 | 自动 promote / 自改代码 |
| 证明双 bin 闭环不写坏 `.homer/contracts` | 再测一遍 lease 唯一（属 Suite S） |
| 可 CI 回归 | 真 Grok/Kimi API |

## 2. 测试分层

| 层 | ID | 确定性 | 规格 | PR（实现后） |
|----|-----|--------|------|--------------|
| Meta-C | C-META | 高 | `../07-metrics-testing.md` | 已必绿 |
| Suite S | S-* | 高 | `../../stress/*` | 已必绿 |
| Fixtures | MS-FIX | 高 | `02` | 必绿 |
| Process CLI | MS-CLI | 高 | `03` | 必绿 |
| Concurrency | MS-RACE | 高 | `04` | 必绿；**RMW 类**按 `01`§3 / `04` 文档化语义（与 M2 一致），**不得** skip；加锁后升 minor 收紧 oracle |
| Chaos | MS-CHAOS | 高 | `05` | 必绿 |
| Lifecycle | MS-LIFE | 高 | `06` | 必绿 |
| Gate capture | MS-GATE | 高 | `07` | 必绿 |
| Loop / C2 | MS-LOOP | 高 | `08` | 必绿 |
| Scale | MS-SCALE | 高 | `09` | 必绿（有时限） |
| Coupled | MS-COUPLED | 高 | `10` | 必绿 |
| Skill | MS-SKILL | 高 | `11` | 必绿 |
| Dogfood | — | 低 | `docs/dogfood/meta.md` | **排除** |

## 3. 危害目录（HM-*）

| ID | 危害 | 注入 | 主规格 |
|----|------|------|--------|
| HM-GATE-CAPTURE | gate 失败未结构化入库 | 漏 `--from-cli-json` / 坏 JSON | 07 |
| HM-LATE | 关波后写 outcome/event | closed wave 再 record | 06 |
| HM-ORPHAN | 孤儿 outcome | 直接写 outcomes 无 wave | 05, 06 |
| HM-BRIEF-HASH | brief 与 hash 不一致 | 篡改 brief 体 | 05, 03 |
| HM-MULTI-OPEN | 多 open 波状态分叉 | 双 wave open | 06 |
| HM-WAVE-RMW | wave 文件无锁读改写 | 并发 record-event/set-claims | 04 |
| HM-M2-SOURCE | M2 计数失真 | 并发 event / 伪造 notes | 01, 04, 10 |
| HM-PROPOSAL-SPAM | 提案洪水 | 多 close + propose | 08 |
| HM-LOOP-POLLUTE | 坏策略固化进 brief | 假 outcome → promote | 08 |
| HM-PROMOTE-TOCTOU | promote 竞态 | 双 promote/reject | 04, 08 |
| HM-STATS-SCALE | stats 重算爆炸 | 大 N outcomes / prefix | 09 |
| HM-PREFIX | path prefix 基数爆炸 | 海量独特前缀 | 09 |
| HM-ROOT | ROOT_MISMATCH | 双 marker 不同层（**产品** `findMetaRepoRoot` 须在返回前检测祖先冲突；v1 实现可能漏检 → 实现 MS 时先修） | 05 |
| HM-CORRUPT | meta 板损坏 | 截断 JSON | 05 |
| HM-CROSS | 双板错位 | claim 完成无 outcome 等 | 10 |
| HM-SKIP-OUTCOME | 跳过 record-outcome | 假 orchestrate | 10, 11 |
| HM-PROC | 仅 in-process 掩盖 argv 问题 | 子进程 meta CLI | 03 |

## 4. 平面

| 平面 | 测什么 | 落点 |
|------|--------|------|
| P-META 板 | `.homer-meta` 状态机与制品 | `src/meta`, `tests/meta-stress` |
| P-BRIDGE | 只读 `.homer` + 双 bin | spawn homer + homer-meta |
| P-LOOP | stats→proposal→promote→brief | 08, 10 |
| P-PROC | bin 入口、`--root`、退出码 | 03 |

## 5. 与 Suite S 边界（锁死）

| 禁止在 MS 重复测 | 归属 |
|------------------|------|
| 同 path 多进程 claim 唯一 oracle | Suite S / S-RACE |
| gate FAR/FRR、forbidden return | Gate C + S-AGENT |
| max_claims budget 本身 | S-SCALE |
| 修改 freeze/lease/gate 语义 | 产品硬边界 |

| MS 必须新增 | 说明 |
|-------------|------|
| meta 文件并发写 | 当前无 claim 级互斥 |
| gate-fail 外置捕获 | Homer 不落盘 failure |
| M2 事件源 + report | record-event |
| C2 / 环污染 | playbook 生效路径 |
| 双 CLI 纪律环 | 10 |

## 6. 仓库落盘（实现预期）

```text
tests/
  helpers/
    spawn-homer-meta.ts
    meta-board.ts
    load-meta-fixture.ts
  fixtures/
    meta/
      green-meta-loop/
      evil-orphan-outcome/
      corrupt-wave-json/
      multi-open-waves/
  meta-stress/
    process-cli.test.ts
    concurrent-meta.test.ts
    chaos-meta.test.ts
    lifecycle.test.ts
    gate-capture.test.ts
    proposals-loop.test.ts
    scale-meta.test.ts
    coupled-loop.test.ts
  meta/                    # 已有 Meta-C，保留

scripts/
  meta-stress/
    README.md
    cli-harness.mjs
    run-meta-wave.mjs
    concurrent-record.mjs
```

## 7. 实施波浪

| Wave | 内容 | 依赖 |
|------|------|------|
| MS0 | helpers + fixtures 骨架 + 03 smoke 扩 | 无 |
| MS1 | 05 chaos + 06 lifecycle | MS0 |
| MS2 | 04 concurrency（文档化 RMW） | MS0 |
| MS3 | 07 gate-capture + 10 coupled | MS0 |
| MS4 | 08 loop + 09 scale | MS1 |
| MS5 | 11 skill + 12 CI | 全部 |

## 8. 与 Meta-C 边界（锁死）

| Meta-C 已覆盖（`tests/meta/**`） | Suite MS 增量 |
|----------------------------------|----------------|
| 单进程 green 环、E1–E7、rules≥3、stats 幂等 | **多 OS 进程** RMW、scale、真 `homer`+`homer-meta` spawn |
| CLI smoke（version/init/prepare/UNFROZEN） | **全命令矩阵** + cwd/`--root` parity |
| in-process promote / validate | 环污染叙事、提案洪水、双板契约写保护 |

**禁止**把 Meta-C 用例原样复制进 `tests/meta-stress` 并算新覆盖；允许共享 helper/asserter。

## 9. 验收（规格层）

- [ ] 本目录模块齐全且与 README 索引一致  
- [ ] 危害目录覆盖 gate 捕获、RMW、C2、双板、ROOT  
- [ ] 明确不重复 Suite S lease/gate；不重复 Meta-C 单进程矩阵  
- [ ] Oracle 审过（v1.1）  

## 10. 版本

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿 |
| v1.1 | 2026-08-05 | Oracle REVISE |
