# Stress scripts

Process-level helpers for Homer Stress Suite S.  
Specs: `docs/specs/stress/03-cli-process.md`, `09-acceptance-ci.md`.

**Prerequisite:** `npm run build` so `bin/homer.js` can load `dist/`.

## cli-harness.mjs

Thin wrapper that spawns Homer as a real subprocess:

```bash
node scripts/stress/cli-harness.mjs --root <dir> [--json] -- <command> ...
```

Examples:

```bash
node scripts/stress/cli-harness.mjs --root /tmp/board -- version
node scripts/stress/cli-harness.mjs --root /tmp/board --json -- claim --paths "src/**" --owner o --id c1
```

- Exit code = child exit code.
- Missing `--root` or command args → prints help, exit **2**.
- Does **not** use a shell (safe path handling).

## run-wave.mjs

Deterministic dual-claim green wave (no LLM). Uses **scheme A'**: L1 has a single acceptance `{ id: "acc-all", command: "echo ok" }`; each claim’s `return.evidence.commands` includes `acc-all`.

```bash
node scripts/stress/run-wave.mjs --tmp
node scripts/stress/run-wave.mjs --root <dir>
node scripts/stress/run-wave.mjs --help
```

### Steps

1. If no frozen board: seed from `tests/fixtures/boards/green-wave-2claim`, or `init` + draft + `freeze`.
2. `claim` `src/**` (owner `impl-src`, id `claim-src`).
3. `claim` `tests/**` (owner `impl-tests`, id `claim-tests`).
4. Write two `return.json` packets with `acc-all` evidence.
5. `gate` both claims.
6. `status` — assert zero active claims.

Exit **0** only if every step succeeds.

`--tmp` creates a temp directory, runs the wave, then deletes it (CI-friendly).

## Related npm scripts (SE wave)

```json
"stress:cli": "node scripts/stress/cli-harness.mjs",
"stress:wave": "node scripts/stress/run-wave.mjs"
```

Until SE lands those in `package.json`, invoke the scripts with `node` directly.

## Vitest helpers

| Helper | Path |
|--------|------|
| Board draft/freeze/return | `tests/helpers/board.ts` |
| Load disk fixture | `tests/helpers/load-fixture.ts` |
| Spawn process CLI | `tests/helpers/spawn-homer.ts` |

Fixtures live under `tests/fixtures/boards/<id>/` with a `manifest.json` each.
