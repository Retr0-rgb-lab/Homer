# Module 06 — Init & Host Adapters — Spec v1.1

> 日期: 2026-08-05  

---

## 摘要

定义 `homer init` 的多宿主 skill 安装与 **能力矩阵**。v1：**Grok Build = full**，**Kimi Code = skills-only**。

## 1. 能力矩阵（发布必含）

| 宿主 | ID | L1 | L2 skills | L3 orchestration | v1 档位 |
|------|-----|----|-----------|------------------|---------|
| Grok Build CLI | `grok` | yes | yes | yes（skill 指导并行 sub + lease） | **full** |
| Kimi Code | `kimi` | yes | yes | no e2e | **skills-only** |
| Claude Code | `claude` | later | later | later | roadmap |
| Codex | `codex` | later | later | later | roadmap |
| Gemini CLI | `gemini` | later | later | later | roadmap |
| OpenCode | `opencode` | later | later | later | roadmap |
| Shared | `agents` | yes optional | `.agents/skills` | n/a | optional |

**未测不得标 full。**

## 2. Skill 安装路径（v1）

以 **项目根** 为基准（非仅 user global，便于仓库可复现）：

| Host | Skills path | 备注 |
|------|-------------|------|
| Grok Build | `.agents/skills/homer-*/SKILL.md` 与/或 `~/.agents/skills` 文档说明 | 与 Grok 文档对齐：项目 `.agents/skills` |
| Kimi Code | 项目 `.kimi/skills/homer-*/` 或文档确认的 Kimi 项目 skills 路径；**实现时以 Kimi 官方文档为准**，本表为初值，适配层可配置 | skills-only |
| Shared | `.agents/skills/homer-*/` | 中立 |

v1 至少安装 skill 包：

1. `homer-orchestrate` — 主 agent：L0 起草、freeze 流程、claim 拆分、派工、gate  
2. `homer-implementer` — 实现 sub：只读冷启动、遵守路径、写 evidence  

## 3. Skill 内容要求（行为契约）

### 3.1 `homer-orchestrate`（主）

必须指示模型：

1. 写/完善 `_draft` L0（六槽位）+ L1  
2. 请人确认 L0 后运行 `homer freeze`  
3. 按路径拆 claim：`homer claim`；重叠则串行  
4. **full（Grok）**：为每 claim 派 subagent，附 cold-start 路径；建议 worktree 隔离（**非 CLI 强制**）  
5. **skills-only**：可单会话顺序实现多个 claim  
6. 收集 return.json 后 `homer gate --claim <id>`  
7. 禁止指示实现 sub 互聊改接口；变更走新 freeze  

### 3.2 `homer-implementer`（子）

1. 只加载 cold-start + 允许路径内文件  
2. 不修改 `.homer/contracts`  
3. 结束后写 `evidence/<id>/return.json`  
4. open_questions 非空时不要假装完成  

## 4. full vs skills-only 测试期望

| | Grok full | Kimi skills-only |
|--|-----------|------------------|
| init 路径存在 | must | must |
| skill 含 gate/freeze 指令 | must | must |
| CI e2e 并行 sub | must（可用 mock/fixture 模拟编排文件流；真 sub 见 nightly） | no |
| CLI 流程 fixture | must | must |

**CI 从不依赖宿主二进制是否已安装**；只断言 `init` 写入的 skill 路径与内容夹具。技能安装路径以官方文档为准，适配层允许 config 覆盖；测试锁「init 实际写出路径」。

## 5. SUPPORT.md

仓库根提供 `SUPPORT.md`（或 README 一节）复制本矩阵；与代码 `src/hosts/matrix.ts` 同源或测试断言一致。

## 6. 验收

- [ ] `homer init`（默认 `agents`）只写 `.agents/skills`；`--hosts grok,kimi` 可创建两边 skill 文件  
- [ ] 矩阵文档与实现一致  
- [ ] orchestrate skill 含「禁 peer」「须 freeze」明文  

## 7. 不在范围

- 自动检测本机安装了哪些 CLI  
- 为 6+ 宿主写满 L3  

## 8. 版本变更

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：CI 不依赖宿主二进制；路径可配置 | 
