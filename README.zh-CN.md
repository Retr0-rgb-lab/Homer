# Homer

[English](./README.md) | **简体中文**

![Homer](image.png)

**Homer：把 coding agents 在长程任务里用契约与门禁连接起来的控制面。**

本项目旨在解决：长程任务中主 agent 拆派多个 sub agent 时，缺少可冻结契约与路径门禁，导致互相改接口、抢写同一路径、验收只靠聊天无法机检。

可选层 **Homer-meta** 实现派发策略的自我进化（同一 npm 包，第二个 CLI）。

> 灵感来自古希腊吟游诗人 Homer——把长程叙事接续成篇；内核是 **Jointer**，保证 sub agents 任务执行的责任分离与质量监控。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

| | |
|--|--|
| **npm 包** | [`@pelec/homer`](https://www.npmjs.com/package/@pelec/homer) |
| **CLI（同包装两个）** | `homer` · `homer-meta` |
| **Node** | ≥ 20 |

## Homer 与 Homer-meta

Homer 提供可靠性，Homer-meta 提供自我迭代能力。

| | **Homer** | **Homer-meta**（可选） |
|--|-----------|------------------------|
| **职责** | 控制面：契约、路径租约、证据、门禁 | 派发**记忆**：从 wave 学习，改进下一波怎么拆 |
| **黑板** | `.homer/` | `.homer-meta/` |
| **命令** | `homer` | `homer-meta` |
| **安装** | `npm i -D @pelec/homer` → 两个 bin 都有 | 同一包 — **没有**单独下载地址 |
| **是否必须** | freeze / claim / gate 需要 | 否 — 可只用 Homer |

```text
  主 agent  ──►  homer freeze / claim / gate     (.homer)
       │
       └── 可选外环 ──►  homer-meta prepare / wave / promote
                              (.homer-meta；只*读* .homer)
```

## 安装

```bash
# one-shot（包名始终是 @pelec/homer）
npx --package=@pelec/homer homer --help
npx --package=@pelec/homer homer-meta --help

# 或项目依赖 — 同时装上两个 CLI
npm install -D @pelec/homer
npx homer --help
npx homer-meta --help
```

从 git 检出：

```bash
npm ci
npm run build
node bin/homer.js --help
node bin/homer-meta.js --help
```

## 快速开始

```bash
# 1. 初始化黑板 + skill（默认写入 .agents/skills）
npx homer init
# 可选：同时安装 Kimi / Grok 宿主目录
# npx homer init --hosts agents,kimi,grok

# 2. 填写 .homer/contracts/_draft/L0.md（六槽位）+ L1.json
# 3. 人批 L0 后 freeze
npx homer freeze --approved-by you

# 4. 路径租约
npx homer claim --paths "src/**" --owner agent-a --id c1

# 5. 实现侧写入 .homer/evidence/c1/return.json
# 6. 门禁
npx homer gate --claim c1
npx homer status
```

其它命令：`release` · `validate` · `version`。全局参数：`--root <path>`、`--json`。

## 宿主能力矩阵

| 宿主 | 档位 | 说明 |
|------|------|------|
| Grok Build CLI | **full** | 协议 + skills + 并行编排指导 |
| Kimi Code | **skills-only** | 协议 + skills；不承诺并行 e2e |
| 其它 | roadmap | 未测不得标 full |

完整矩阵与 skill 路径见 **[SUPPORT.md](./SUPPORT.md)**。

## 测试

```bash
npm test          # vitest — unit + domain + CLI + gate C integration
npm run build     # tsc → dist/
```

Gate C（evil fixtures、freeze supersede、init grok/kimi 路径）在 `tests/integration/`。CI 在 Node 20 上运行，不依赖宿主二进制。

## 文档

| 路径 | 内容 |
|------|------|
| [SUPPORT.md](./SUPPORT.md) | 宿主能力矩阵 |
| [docs/specs/](./docs/specs/) | v1 分模块实现规格 + JSON Schema |
| [docs/plans/](./docs/plans/) | 实现计划（W0–W5） |
| [docs/dogfood/](./docs/dogfood/) | 手工长程 dogfood 剧本 |
| [docs/知识库/](./docs/知识库/) | 产品共识与调研 |

## CLI 表面（`homer`）

`init` · `freeze` · `status` · `claim` · `release` · `validate` · `gate` · `version`

## Homer-meta — 派发自我进化（同一包）

Homer 是 **one-shot 控制面**：`gate` 后 evidence 只归档，不会自动改进「下一波怎么拆 / 怎么救」。  
**Homer-meta** 在 `.homer-meta/` 上跑外环，让主 agent **跨 wave 越用越会派活**（D1 分解、D2 路径切分、D5 恢复），且**不改** freeze / lease / gate 语义。

| 环节 | 做什么 |
|------|--------|
| `prepare` | 汇总 stats + active playbooks → planner **brief**（D1 / D2 / D5 提示） |
| `wave open` → outcomes → `wave close` | 绑定 brief；记录 claim 成败与 lease 冲突；产出 wave report（M1–M3）与 **proposals** |
| `promote` / `reject` | **仅人**把 proposal 升为 playbook（永不 auto-promote） |
| 下一波 `prepare` | brief 注入已 promote 的 playbook → 少重复踩坑 |

**规则：** meta 只 **读** `.homer/`，不改写契约或 claim 状态。只需要门禁时可以完全跳过 meta。

### 快速开始（meta）

```bash
# 前提：npm install -D @pelec/homer
npx homer-meta init --with-skills          # 黑板 .homer-meta/（默认 skill 在 .agents）
npx homer-meta prepare                     # 下一波 brief
npx homer-meta wave open --id w001 --brief-id <id> --claims c1
# … 照常 homer freeze / claim / gate …
npx homer-meta record-outcome --claim c1 --wave w001
npx homer-meta wave close --id w001        # 出现 proposals
npx homer-meta promote --proposal <id>     # 仅人
npx homer-meta prepare                     # 新 brief 含 playbooks_applied
```

其它命令：`status` · `validate` · `record-event` · `reject` · `stats` · `version`。  
规格：[`docs/specs/meta/`](./docs/specs/meta/) · 剧本：[`docs/dogfood/meta.md`](./docs/dogfood/meta.md)

## 许可证

[MIT](./LICENSE) · https://github.com/Retr0-rgb-lab/Homer
