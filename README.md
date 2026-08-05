# Homer

**English** | [简体中文](./README.zh-CN.md)

![Homer](image.png)

**Homer is a control plane that connects coding agents on long-horizon work through contracts and gates.**

It targets this problem: when a lead agent fans out sub-agents on a long task without frozen contracts and path gates, they renegotiate interfaces with each other, race on the same paths, and treat “done” as chat greenlights that cannot be machine-checked.

The optional **Homer-meta** layer adds self-evolving dispatch strategy (same package, second CLI).

> Named after the ancient poet Homer—stitching long narratives into one continuous work. The core idea is **Jointer**: separation of responsibility and quality control for sub-agent execution.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

| | |
|--|--|
| **npm package** | [`@pelec/homer`](https://www.npmjs.com/package/@pelec/homer) |
| **CLIs (both in that package)** | `homer` · `homer-meta` |
| **Node** | ≥ 20 |

## Homer vs Homer-meta

They are **not** two npm packages. One install ships **two binaries**:

| | **Homer** | **Homer-meta** (optional) |
|--|-----------|---------------------------|
| **Role** | Control plane: contracts, path leases, evidence, gates | Dispatch **memory**: learn from waves, improve the *next* plan |
| **Board** | `.homer/` | `.homer-meta/` |
| **CLI** | `homer` | `homer-meta` |
| **Install** | `npm i -D @pelec/homer` → both bins available | Same package — no separate download |
| **Required?** | Yes, for freeze / claim / gate | No — Homer alone is valid |

```text
  lead agent  ──►  homer freeze / claim / gate     (.homer)
       │
       └── optional outer loop ──►  homer-meta prepare / wave / promote
                                         (.homer-meta; only *reads* .homer)
```

## Install

```bash
# one-shot (either binary; package name is always @pelec/homer)
npx --package=@pelec/homer homer --help
npx --package=@pelec/homer homer-meta --help

# or project dependency — installs both CLIs
npm install -D @pelec/homer
npx homer --help
npx homer-meta --help
```

From a git checkout:

```bash
npm ci
npm run build
node bin/homer.js --help
node bin/homer-meta.js --help
```

## Quickstart

```bash
# 1. Initialize board + skills under .agents/skills (default)
npx homer init
# optional: also install Kimi/Grok host trees
# npx homer init --hosts agents,kimi,grok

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

| Host | Tier | Notes |
|------|------|--------|
| Grok Build CLI | **full** | Protocol + skills + parallel orchestration guidance |
| Kimi Code | **skills-only** | Protocol + skills; no promised parallel e2e |
| Others | roadmap | Must not claim **full** until tested |

Full matrix and skill paths: **[SUPPORT.md](./SUPPORT.md)**.

## Test

```bash
npm test          # vitest — unit + domain + CLI + gate C integration
npm run build     # tsc → dist/
```

Gate C (evil fixtures, freeze supersede, init grok/kimi paths) lives under `tests/integration/`. CI runs on Node 20 without host binaries.

## Docs

| Path | Contents |
|------|----------|
| [SUPPORT.md](./SUPPORT.md) | Host capability matrix |
| [docs/specs/](./docs/specs/) | v1 module specs + JSON Schema |
| [docs/plans/](./docs/plans/) | Implementation plans (W0–W5) |
| [docs/dogfood/](./docs/dogfood/) | Manual long-horizon dogfood scripts |
| [docs/知识库/](./docs/知识库/) | Product consensus and research notes |

## CLI surface (`homer`)

`init` · `freeze` · `status` · `claim` · `release` · `validate` · `gate` · `version`

## Homer-meta — self-evolving dispatch (same package)

Homer is a **one-shot control plane**: after `gate`, evidence is archived; nothing automatically improves *how* the next wave is split or recovered.  
**Homer-meta** adds an outer loop on `.homer-meta/` so the lead agent **gets better at dispatch over waves** (D1 decomposition, D2 path splits, D5 recovery), without changing freeze / lease / gate semantics.

| Step | What it does |
|------|----------------|
| `prepare` | Fold stats + active playbooks into a planner **brief** (D1 / D2 / D5 hints) |
| `wave open` → outcomes → `wave close` | Bind the brief; record claim success/failure and lease conflicts; emit wave report (M1–M3) and **proposals** |
| `promote` / `reject` | **Humans only** promote a proposal to a playbook (never auto-promote) |
| Next `prepare` | Inject promoted playbooks into the brief → fewer repeated mistakes |

**Rules:** meta only **reads** `.homer/`; it never rewrites contracts or claim status. Skip meta entirely if you only need gates.

### Quickstart (meta)

```bash
# after: npm install -D @pelec/homer
npx homer-meta init --with-skills          # board .homer-meta/ (+ skills under .agents by default)
npx homer-meta prepare                     # brief for next wave
npx homer-meta wave open --id w001 --brief-id <id> --claims c1
# … homer freeze / claim / gate as usual …
npx homer-meta record-outcome --claim c1 --wave w001
npx homer-meta wave close --id w001        # proposals appear
npx homer-meta promote --proposal <id>     # human only
npx homer-meta prepare                     # playbooks_applied in new brief
```

Other meta commands: `status` · `validate` · `record-event` · `reject` · `stats` · `version`.  
Specs: [`docs/specs/meta/`](./docs/specs/meta/) · Manual script: [`docs/dogfood/meta.md`](./docs/dogfood/meta.md)

## License

[MIT](./LICENSE) · https://github.com/Retr0-rgb-lab/Homer
