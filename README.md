# Homer
![alt text](image.png)

**Homer：把 coding agents 在长程任务里用契约与门禁连接起来的控制面。**


本项目旨在解决：长程任务中主 agent 拆派多个 sub agent 时，缺少可冻结契约与路径门禁，导致互相改接口、抢写同一路径、验收只靠聊天无法机检。

可选层 **Homer-meta** 实现派发策略的自我进化。

> 灵感来自古希腊吟游诗人 Homer——把长程叙事接续成篇；内核是 **Jointer**，保证 sub agents 任务执行的责任分离与质量监控。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**Package:** [`@pelec/homer`](https://www.npmjs.com/package/@pelec/homer) · **CLI:** `homer` · `homer-meta` · **Node:** ≥ 20

## Install

```bash
# one-shot
npx @pelec/homer --help

# or project dependency
npm install -D @pelec/homer
npx homer --help
```

From a git checkout:

```bash
npm ci
npm run build
node bin/homer.js --help
```

## Quickstart

```bash
# 1. Initialize board + host skills (default: grok + kimi)
npx homer init
# or: npx homer init --hosts grok,kimi

# 2. Fill .homer/contracts/_draft/L0.md (six sections) + L1.json
# 3. Human-approve L0, then freeze
npx homer freeze --approved-by you

# 4. Lease paths
npx homer claim --paths "src/**" --owner agent-a --id c1

# 5. Implementer writes .homer/evidence/c1/return.json
# 6. Gate
npx homer gate --claim c1
npx homer status
```

Other commands: `release` · `validate` · `version`. Global flags: `--root <path>`, `--json`.

## Host capability matrix

| 宿主 | 档位 | 说明 |
|------|------|------|
| Grok Build CLI | **full** | 协议 + skills + 并行编排指导 |
| Kimi Code | **skills-only** | 协议 + skills；不承诺并行 e2e |
| 其它 | roadmap | 未测不得标 full |

Full matrix and skill paths: **[SUPPORT.md](./SUPPORT.md)**.

## Test

```bash
npm test          # vitest — unit + domain + CLI + gate C integration
npm run build     # tsc → dist/
```

Gate C (evil fixtures, freeze supersede, init grok/kimi paths) lives under `tests/integration/`. CI runs on Node 20 without host binaries.

## Docs

| 路径 | 内容 |
|------|------|
| [SUPPORT.md](./SUPPORT.md) | 宿主能力矩阵 |
| [docs/specs/](./docs/specs/) | v1 分模块实现规格 + JSON Schema |
| [docs/plans/](./docs/plans/) | 实现计划（W0–W5） |
| [docs/dogfood/](./docs/dogfood/) | 手工长程 dogfood 剧本 |
| [docs/知识库/](./docs/知识库/) | 产品共识与调研 |

## CLI surface

`init` · `freeze` · `status` · `claim` · `release` · `validate` · `gate` · `version`

### Optional companion: `homer-meta`（派发自我进化）

Homer 本身是 **one-shot 控制面**：gate 后 evidence 归档，不自动改进下一波怎么派活。  
**Homer-meta** 在独立黑板 `.homer-meta/` 上跑外环，让主 agent **越用越会拆任务**：

| 环节 | 做什么 |
|------|--------|
| `prepare` | 汇总 stats + active playbooks → 生成 planner **brief**（D1 分解 / D2 路径切分 / D5 失败恢复提示） |
| `wave open` → outcomes → `wave close` | 绑定 brief，记录 claim 成败与 lease 冲突，产出 wave report（M1–M3）与 **proposals** |
| `promote` / `reject` | **仅人**把 proposal 升为 playbook（C2：永不 auto-promote） |
| 下一波 `prepare` | brief 注入已 promote 的 playbook → 少重复踩坑 |

它只 **读** `.homer/`，**不改写** contracts / freeze / lease / gate。不用 meta 时 Homer 单独可用。

```bash
npx homer-meta init
npx homer-meta prepare                          # brief for next wave
npx homer-meta wave open --id w001 --brief-id <id> --claims c1
# after homer gate:
npx homer-meta record-outcome --claim c1 --wave w001
npx homer-meta wave close --id w001             # proposals appear
npx homer-meta promote --proposal <id>          # human only
npx homer-meta prepare                          # playbooks_applied in new brief
```

规格：[`docs/specs/meta/`](./docs/specs/meta/) · 手工剧本：[`docs/dogfood/meta.md`](./docs/dogfood/meta.md)

## License

[MIT](./LICENSE) · https://github.com/Retr0-rgb-lab/Homer
