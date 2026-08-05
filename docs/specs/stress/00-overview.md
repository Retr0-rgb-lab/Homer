# Stress Suite S — Overview — Spec v1.1

> 日期: 2026-08-05  
> 前置: 产品 v1.1 控制面已实现；Gate C 主体已绿  

---

## 摘要

定义 Homer **Stress Suite S**：在 Gate C 之上，用确定性手段压测控制面与 skill 协议。覆盖并发租约、进程态 CLI、磁盘 fixture、板 chaos、脚本假 agent、scale 与 skill 内容一致性。**不含**真宿主 nightly dogfood。

## 1. 目标

| 目标 | 非目标 |
|------|--------|
| 证明 lease 在并发下唯一或可文档化失败模式 | 提升模型 coding 能力 |
| Gate 对 evil 的 FAR=0、合法 FRR=0 | 用 LLM-as-judge 判代码质量 |
| 模拟 agent 真实调用方式（子进程 + `--root`） | 依赖 Grok/Kimi API key |
| 脚本假 agent 验证 skill **可被 CP 强制** 的规则 | 证明 skill 文案能让任意模型听话 |
| 可 CI 回归 | 非确定性长程 dogfood |

## 2. 测试分层（全套）

| 层 | ID | 确定性 | 规格 | PR |
|----|-----|--------|------|-----|
| Unit + Domain + Gate C | C | 高 | `07-testing.md` | 必绿 |
| Disk fixtures | S-FIX | 高 | `02-fixtures.md` | 必绿 |
| Process CLI harness | S-CLI | 高 | `03-cli-process.md` | 必绿（smoke） |
| Concurrency / race | S-RACE | 高 | `04-concurrency.md` | 必绿；失败则修 claim 互斥（`03` v1.2） |
| Chaos board/FS | S-CHAOS | 高 | `05-chaos.md` | 必绿 |
| Scripted agents | S-AGENT | 高 | `06-scripted-agents.md` | 必绿 |
| Scale | S-SCALE | 高 | `07-scale.md` | 必绿（有时限） |
| Skill content | S-SKILL | 高 | `08-skill-content.md` | 必绿 |
| Real host dogfood | — | 低 | `docs/dogfood/` | **本套件排除** |

## 3. 危害目录（Hazard Catalog）

| ID | 危害 | 注入 | 主规格 |
|----|------|------|--------|
| H-SPEC | 非法/残缺契约 | 坏 draft | Gate C + S-FIX |
| H-BOUND | 越权路径 | evil return / claim | Gate C + S-AGENT |
| H-LEASE | 重叠租约 | 并发 claim | S-RACE |
| H-HAND | 残缺回传 | 缺字段 return | Gate C + S-FIX |
| H-STALE | 旧契约版本 | re-freeze / 旧 version | Gate C + S-FIX |
| H-VERIFY | 假 evidence | 空 commands / 错 id | Gate C + S-AGENT |
| H-TERM | 错误状态 gate | released/completed 再 gate | Gate C |
| H-BUDGET | 超 max_claims | 灌 claim | S-SCALE |
| H-RACE | 同 path 并行 claim | multi-process | S-RACE |
| H-FS | 损坏板 / 中断写 | 截断 JSON、kill | S-CHAOS |
| H-DUP | 重复 claim id | CLAIM_EXISTS | Gate C |
| H-SKILL | skill 内容漂移/缺段 | 篡改 template 或 init 输出 | S-SKILL |
| H-PROC | 仅 in-process 掩盖 argv/cwd 问题 | 子进程 CLI | S-CLI |

## 4. 平面（Planes）

| 平面 | 测什么 | 实现落点 |
|------|--------|----------|
| P0 控制面 | freeze/claim/gate 状态机 | `src/*`, `tests/stress`, fixtures |
| P1 Skill 协议 | 假 agent 是否触发 CP 拒绝 | `scripts/stress/adversarial`, `tests/skill` |
| P2 进程边界 | bin 入口、`--root`、JSON 退出码 | `scripts/stress`, spawn helper |
| P3 经济代理 | packet 字节、再 claim 次数（无 LLM） | scale + agent 脚本指标钩子 |

**真宿主 dogfood / 真模型 API 不在本 suite**（与平面 P2「进程边界」无关）。

## 5. 仓库落盘布局（规范）

```text
tests/
  helpers/
    board.ts              # 写 draft/return/freeze/claim 辅助（去重）
    load-fixture.ts       # 复制 fixtures/boards/<name> → temp root
    spawn-homer.ts        # spawn node bin/homer.js | dist
  fixtures/
    boards/
      evil-forbidden/
      evil-overlap-claim/
      evil-unfrozen/
      evil-stale-version/
      evil-fake-tests/
      green-wave-2claim/
      scale-near-budget/
      corrupt-claim-json/
  stress/
    concurrent-claim.test.ts
    scale-claims.test.ts
    chaos-board.test.ts
    process-cli.test.ts
  skill/
    content.test.ts
    adversarial-protocol.test.ts
  integration/            # 已有 gate-c；可改为 load fixture

scripts/
  stress/
    README.md
    cli-harness.mjs
    run-wave.mjs
    concurrent-claim.mjs
    adversarial/
      good-implementer.mjs
      evil-overlap.mjs
      evil-forbidden.mjs
      evil-fake-tests.mjs
```

## 6. 实施顺序（波浪）

| Wave | 交付 | 依赖 | 估计 |
|------|------|------|------|
| S0 | helpers 抽取 + load-fixture | 现有 tests | 0.5d |
| S1 | fixtures 五 evil + green-wave-2claim | S0 | 0.5–1d |
| S2 | process CLI smoke + run-wave | S1 | 0.5d |
| S3a | 产品 `createClaim` 互斥（`03` v1.2） | S0 | 0.5–1d |
| S3b | concurrent-claim S-RACE-1..3 转绿 | S3a | 0.5–1d |
| S4 | chaos-board | S0 | 0.5d |
| S5 | scripted agents + skill content | S1 | 1d |
| S6 | scale + npm scripts + CI job | S3–S5 | 0.5d |

S3a 完成后 S3b 串行；S4 与 S5 在 helpers 稳定后可与 S3b 并行（文件不交）。

## 7. 验收（本 overview）

- [ ] 本目录全部模块规格被实现或明确映射到测试用例  
- [ ] `npm run test:stress`（见 09）绿  
- [ ] PR 矩阵按 09 执行  
- [ ] **无** nightly dogfood 作为本 suite 必选项  

## 8. 不在范围

- `scripts/stress/nightly-grok.*` 作为必交付  
- 真模型 token 账单、pass@k 编码任务  
- peer mesh agent 模拟（产品禁止 peer；仅测 CP 侧）  
- 分布式多机 stress  

## 9. 版本变更

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle REVISE 合入：产品互斥 must、A' only、race oracle、P1 锁定 |
