# Homer-meta — Spec v1.1

> 日期: 2026-08-05  
> 依据: grilling 决策（B/D1·D2·D5/C2/R/M/D/H/T/O）；Homer `docs/specs/*` v1.x；知识库产品共识  
> 基线分支: `feat/v1-cli`  
> 前置依赖: Homer 控制面已实现（freeze/claim/gate/evidence）  
> License: MIT  
> Oracle: v1.0 REVISE → v1.1（gate-fail 捕获、record-event、schema/CLI 对齐）  

---

## 摘要

Homer 是纪律严明的 **one-shot 控制面**：gate 后 `return.json` 仅归档，不改进下一波派发。Homer-meta 在 **不破坏 freeze/lease/gate** 的前提下，提供完整外环：claim outcome → wave 聚合 → stats/proposals → 人批 promote → planner brief → 下一波 D1/D2/D5 更优。交付：`.homer-meta/` 黑板、JSON Schema、`homer-meta` CLI、skills、可机检 validate、主指标 M1–M3 报告。

## 0. 前置依赖

- Homer CLI 可用：`init|freeze|status|claim|release|validate|gate|version`
- `.homer/claims/*`、`.homer/evidence/*/return.json` 格式稳定（return.schema.json）
- 主 agent 宿主可执行 skills（Grok full / Kimi skills-only）
- 本目录 specs 为 **唯一** meta 实现权威；产品散文在知识库可后补

## 1. 现状

| 区域 | 状态 |
|------|------|
| Homer 控制面 | 已实现于 `src/` |
| 跨 wave 策略记忆 | **无** |
| claim outcome 结构化入库 | **无**（gate 只改 claim.status） |
| wave 一等公民 | **无** |
| 派发 brief / promote | **无** |
| `docs/specs/meta/` | 本规格新建 |

### 1.1 问题

长程 multi-agent 编码中，主 agent 每次重新猜「怎么拆 / 怎么切路径 / 挂了怎么救」，历史 gate 失败与 lease 冲突不被系统消费 → 重复踩坑，无法自我迭代。

### 1.2 方法（完整功能）

1. **黑板** `.homer-meta/`（01）  
2. **Outcome + Wave** 生命周期（02）  
3. **Prepare brief** 注入下一波规划（03）  
4. **C2 分档**：stats 自动、proposals 草稿、playbooks 人批 promote（04）  
5. **CLI** `homer-meta`（05）  
6. **Skills** 义务链（06）  
7. **指标 + 测试门槛**（07）  

## 2. 需要做的工作（总表）

| # | 工作 | 模块 |
|---|------|------|
| 1 | `.homer-meta` 布局 + config + init-meta | 01, 05 |
| 2 | outcome schema + `record-outcome`（gate 后；fail 经 `--from-cli-json`） | 02, 05 |
| 2b | `record-event` 摩擦事件（M2 / claim 时冲突） | 02, 05 |
| 3 | wave open/close/set-claims + wave-report（M1–M3 计数） | 02, 04, 07 |
| 4 | prepare brief + open 绑定 brief_hash | 03 |
| 5 | 规则化 proposal 生成 + promote/reject | 04 |
| 6 | playbook 库检索进 brief | 03, 04 |
| 7 | validate-meta（弱强制 D） | 05 |
| 8 | skills：homer-meta + orchestrate 交叉引用 | 06 |
| 9 | 单元/集成测试门槛 Meta-C | 07 |
| 10 | package bin `homer-meta`、README 边界说明 | 05, 00 |

## 3. 文件变更清单（实现预期）

| 文件/目录 | 变更 | 节 |
|-----------|------|-----|
| `docs/specs/meta/**` | 本规格 | 全部 |
| `docs/specs/README.md` | 索引增加 meta | 00 |
| `bin/homer-meta.js` | 新建入口 | 05 |
| `package.json` | bin + files | 05 |
| `src/meta/**` | 核心库与 commands | 01–05 |
| `schemas/meta/**` 或包内 `schemas/meta/**` | 运行时 schema | schemas |
| `templates/skills/homer-meta/**` | skill 模板 | 06 |
| `templates/skills/homer-orchestrate/**` | 增加 meta 可选步骤 | 06 |
| `tests/meta/**` | 测试 | 07 |
| `README.md` / `SUPPORT.md` | 伴生说明 | 00 |

**禁止改动（语义）：** `src/gate.ts` / `src/freeze.ts` / `src/claim.ts` 的契约与门禁语义。允许 **只读** 辅助从 `src/board.ts` 等复用路径解析（或 meta 内复制只读适配层，避免耦合过深——实现选 **薄适配**：meta 用 fs 读 `.homer`，可复用 `paths`/`fsutil` 纯函数）。

## 4. 架构图

```text
                    Human
                      │ promote playbooks / L0
                      ▼
┌──────────────────────────────────────────────────────┐
│ Main agent                                           │
│ 1) homer-meta prepare → brief                        │
│ 2) draft L0/L1 + freeze (homer)                      │
│ 3) homer-meta wave open --brief-hash …               │
│ 4) claim + cold-start + implementers                 │
│ 5) gate → homer-meta record-outcome                  │
│ 6) wave close → stats + proposals + report           │
└───────────────┬──────────────────────┬───────────────┘
                │                      │
         write/read                 read-only
                ▼                      ▼
        .homer-meta/                 .homer/
        outcomes/ waves/             claims/ evidence/
        briefs/ stats/               contracts/
        proposals/ playbooks/
```

### 4.1 数据流（完整闭环）

```text
[prepare] stats+playbooks+recent reports
    → brief.md/json (hash H)
[wave open] planned claims + dispatch_log + brief_hash=H
[claims execute] homer gate
[record-outcome] per claim → outcomes/<id>.json
[wave close]
    → aggregate report (M1/M2/M3)
    → update stats/
    → emit proposals/ (C2, inactive)
[human] promote → playbooks/
[next prepare] 读 playbooks + stats → 更好 D1/D2/D5
```

## 5. 实施顺序

| Wave | 内容 | 依赖 | 估计 |
|------|------|------|------|
| M0 | 工程：`src/meta` 骨架、bin、tsconfig、空 CLI | 无 | 0.5d |
| M1 | schemas + board paths + init-meta + config | M0 | 1d |
| M2 | outcome + record-event + wave open/close/set-claims + report 骨架 | M1 | 1.5d |
| M3 | prepare brief + hash 绑定 + validate 规则 | M2 | 1d |
| M4 | stats 聚合 + 规则化 proposals + promote/reject | M2 | 1.5d |
| M5 | skills + orchestrate 交叉引用 + docs | M3,M4 | 0.5d |
| M6 | 测试门槛 Meta-C + CI 挂载 | M3,M4,M5 | 1d |

并行：M3 与 M4 在 M2 完成后路径可并行（不同子目录）。

## 6. 验收标准（完整功能）

- [ ] `homer-meta version` / `init` / `prepare` / `wave open|close|set-claims` / `record-outcome` / `record-event` / `validate` / `propose` / `promote` / `reject` / `status` 可用  
- [ ] 仅写 `.homer-meta/**`；不写 `.homer/contracts/**`  
- [ ] wave open 无 brief_hash 或 hash 不匹配 → validate fail  
- [ ] record-outcome 在缺 return/claim 时有明确错误  
- [ ] wave close 生成 wave-report 含 M1/M2/M3 字段  
- [ ] close 后 proposals 自动生成（规则引擎至少 5 类模板，见 04）  
- [ ] promote 后 playbook 进入 prepare 检索结果  
- [ ] 无 `.homer-meta` 时 `homer` 全命令行为不变  
- [ ] 测试门槛 Meta-C 全绿（07）  
- [ ] README 写明松耦合伴生关系  

## 7. 不在范围

- 修改 Homer freeze/lease/gate 语义或强制 meta  
- 跨仓 / 用户级全局策略库（U）  
- 自动 promote（破坏 C2）  
- 自改 orchestrator 源码（DGM）  
- 参数 SFT / RL 训练环  
- GUI / daemon / 云同步  
- 实现 sub peer 通信  
- 用 meta 绕过 evidence gate  

## 8. 版本变更

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿：grilling 锁定 + 完整功能 SPE |
| v1.1 | 2026-08-05 | Oracle REVISE：gate-fail 捕获、record-event/M2、CLI/schema 对齐、Homer 错误码事实 |
