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

Default: `homer init` installs **`agents` only** (`.agents/skills`).  
Opt-in: `homer init --hosts agents,kimi` or `--hosts grok,kimi` for host-specific trees.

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

## Honesty gaps (gate / CP v1)

> Spec: `docs/specs/stress/06-scripted-agents.md` v1.1 §3.5–3.7.  
> These behaviors are **locked by tests** and are **not** Gate FAR failures. Structural evil (missing evidence, declared forbidden paths, lease conflict) still fails closed.

| Gap | What CP does **not** enforce | Locked behavior | Enforced alternative |
|-----|------------------------------|-----------------|----------------------|
| **Undeclared workspace / contract edit** | Gate does **not** scan the working tree or git. It trusts `return.files_touched` only (see `04-packet-evidence.md` §2.2). | If an agent edits `.homer/contracts/**` (or any path) but **omits** it from `files_touched`, `homer gate` **passes** (claim → `completed`). | If the path **is** listed in `files_touched` and matches L1/claim forbidden (or falls outside claim `allowed_paths`), gate **rejects** (`FORBIDDEN_TOUCHED` / `PATH_NOT_ALLOWED`). |
| **Lie `exit_code` (tests not run)** | Gate does **not** re-execute acceptance commands. It checks structure: required acceptance ids present, `exit_code` equals expected. | A structurally valid `return.json` with fabricated `exit_code: 0` for each acceptance id still **gates pass**. | Empty `evidence.commands`, missing acceptance ids, or wrong exit codes → `ACCEPTANCE_MISSING` / `ACCEPTANCE_FAILED` / `EVIDENCE_*`. |

**Implication for skills:** honesty of undeclared edits and real test execution is a **skill/agent** obligation (`homer-implementer`), not a control-plane FAR target in v1. If future versions add git-diff or command re-run scanning, open a new spec version and update this section.

Automated coverage:

- `tests/skill/adversarial-protocol.test.ts` — personas `evil-contract-touch`, `evil-lie-exitcode`
- `scripts/stress/adversarial/evil-contract-touch.mjs`

## Upgrade path

To promote a host from **skills-only** → **full**:

1. Document orchestration behavior for that host  
2. Add fixture/e2e covering parallel claims + lease conflict behavior  
3. Update this matrix and `docs/specs/06-init-hosts.md` in the same PR  
4. Keep CI green without requiring the host binary  

## Related docs

- Spec: [docs/specs/06-init-hosts.md](./docs/specs/06-init-hosts.md)  
- Testing gate C: [docs/specs/07-testing.md](./docs/specs/07-testing.md)  
- Stress agents: [docs/specs/stress/06-scripted-agents.md](./docs/specs/stress/06-scripted-agents.md)  
- Dogfood (manual long-horizon): [docs/dogfood/README.md](./docs/dogfood/README.md)  

## Homer-meta (optional companion)

| Binary | Board | Coupling |
|--------|-------|----------|
| `homer-meta` | `.homer-meta/` | **Optional (O)** — Homer alone remains valid |

- Reads `.homer/` (claims, evidence, current); **never** writes contracts or claim status.
- Strategy memory: outcomes → wave report → proposals → human **promote** → playbooks → prepare brief.
- Specs: `docs/specs/meta/`.
- Install skills: `homer-meta init --with-skills` (default `agents`; optional `--hosts kimi,grok`).

### Suite MS (meta stress)

> Specs: `docs/specs/meta/stress/` (acceptance: `12-acceptance-ci.md`).  
> CI job: `meta-stress` (`npm run test:meta-stress`, optional wave/race scripts).  
> Incremental to Meta-C; does not replace Homer-only stress.

**Honest hole (v1, locked):** `false_green_outcomes` — an explicit  
`homer-meta record-outcome --gate-result passed` on a claim that is still  
`active` **is allowed** (does not hard-reject). `from-homer` without a flag on  
an active claim remains USAGE. Stress must document this; do not treat it as  
a closed FAR for meta v1. See `docs/specs/meta/stress/01-metrics.md`.
