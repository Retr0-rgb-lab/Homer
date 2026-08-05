# Homer

**Homer：把 coding agents 在长程任务里用契约与门禁连接起来的控制面。**

> 灵感来自古希腊吟游诗人 Homer——把长程叙事接续成篇；内核是 **Jointer**：连接的是契约与门禁，不是 agent 群聊。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**Package:** [`@retr0-rgb-lab/homer`](https://www.npmjs.com/package/@retr0-rgb-lab/homer) · **CLI:** `homer` · **Node:** ≥ 20

## Install

```bash
# one-shot
npx @retr0-rgb-lab/homer --help

# or project dependency
npm install -D @retr0-rgb-lab/homer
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

### Optional companion: `homer-meta`

Self-improving **dispatch memory** lives in a separate bin and board (`.homer-meta/`). It only **reads** `.homer/` and never changes freeze/lease/gate semantics.

```bash
npx homer-meta init
npx homer-meta prepare
npx homer-meta wave open --id w001 --brief-id <id>
# after homer gate:
npx homer-meta record-outcome --claim c1 --wave w001
npx homer-meta wave close --id w001
npx homer-meta promote --proposal <id>   # human only
```

Specs: [`docs/specs/meta/`](./docs/specs/meta/). Homer alone remains valid without meta.

## License

[MIT](./LICENSE) · https://github.com/Retr0-rgb-lab/Homer
