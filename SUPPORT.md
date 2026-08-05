# Homer host support matrix

> Source of truth for v1 host capability claims. Spec: `docs/specs/06-init-hosts.md`.
> **Rule: untested hosts must not be marked full.**

## Capability tiers

| Tier | Meaning |
|------|---------|
| **full** | Protocol + CLI + skills + parallel orchestration (subagents + lease guidance) measured |
| **skills-only** | Protocol + CLI + skills install; sequential / weak spawn only — no parallel e2e commitment |
| **roadmap** | Planned; not claimed for v1 |

## v1 matrix

| Host | ID | L1 protocol | L2 skills (`init`) | L3 orchestration | v1 tier |
|------|-----|-------------|--------------------|------------------|---------|
| Grok Build CLI | `grok` | yes | yes (`.agents/skills/homer-*/`) | yes (skill guides parallel sub + lease) | **full** |
| Kimi Code | `kimi` | yes | yes (`.kimi/skills/homer-*/`) | no e2e | **skills-only** |
| Claude Code | `claude` | later | later | later | roadmap |
| Codex | `codex` | later | later | later | roadmap |
| Gemini CLI | `gemini` | later | later | later | roadmap |
| OpenCode | `opencode` | later | later | later | roadmap |
| Shared / neutral | `agents` | yes (optional) | `.agents/skills` | n/a | optional |

## Skills installed by `homer init`

| Host | Skills path |
|------|-------------|
| Grok Build (`grok`) | `.agents/skills/homer-orchestrate/SKILL.md`, `.agents/skills/homer-implementer/SKILL.md` |
| Kimi Code (`kimi`) | `.kimi/skills/homer-orchestrate/SKILL.md`, `.kimi/skills/homer-implementer/SKILL.md` |
| Shared (`agents`) | `.agents/skills/homer-*/` (neutral) |

Default: `homer init` installs **grok + kimi**.

Packages:

1. **`homer-orchestrate`** — main agent: draft L0/L1, human-approve, freeze, claim split, dispatch, gate  
2. **`homer-implementer`** — implementer sub: cold-start only, path discipline, write `return.json`

## full vs skills-only expectations

| Check | Grok **full** | Kimi **skills-only** |
|-------|---------------|----------------------|
| `init` skill paths exist | must | must |
| Skills include freeze / gate / claim guidance | must | must |
| CLI freeze → claim → gate fixture (red + green) | must | must |
| Parallel subagent orchestration e2e in CI | must (fixture / mock flow; real subs optional nightly) | no |
| Host binary required in CI | **never** | **never** |

CI only asserts files written by `init` and deterministic control-plane tests. Real Grok/Kimi binaries are not required for PR green.

## Upgrade path

To promote a host from **skills-only** → **full**:

1. Document orchestration behavior for that host  
2. Add fixture/e2e covering parallel claims + lease conflict behavior  
3. Update this matrix and `docs/specs/06-init-hosts.md` in the same PR  
4. Keep CI green without requiring the host binary  

## Related docs

- Spec: [docs/specs/06-init-hosts.md](./docs/specs/06-init-hosts.md)  
- Testing gate C: [docs/specs/07-testing.md](./docs/specs/07-testing.md)  
- Dogfood (manual long-horizon): [docs/dogfood/README.md](./docs/dogfood/README.md)  
