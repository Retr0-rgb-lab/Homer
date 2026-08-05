#!/usr/bin/env node
/**
 * Persona: evil-forbidden
 * Spec: docs/specs/stress/06-scripted-agents.md §3.3
 *
 * Planted claim (createClaim would reject forbidden-in-allowed) + files_touched
 * hits forbidden → gate exit 1 FORBIDDEN_TOUCHED or PATH_NOT_ALLOWED.
 */
import {
  cleanupTmp,
  ensureHomerBin,
  fail,
  freezeBoard,
  goodReturn,
  ok,
  parseArgs,
  parseJsonLine,
  plantClaim,
  resolveRoot,
  runHomer,
  writeReturn,
} from "./_lib.mjs";

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help || (!parsed.root && !parsed.tmp)) {
    console.log(`Usage: node evil-forbidden.mjs --tmp | --root <dir>`);
    process.exit(parsed.help ? 0 : 2);
  }
  ensureHomerBin();
  const { root, tmpDir } = resolveRoot(parsed);
  try {
    await freezeBoard(root, {
      forbidden_paths: [".homer/contracts/**", "secret/**", "secrets/**"],
    });

    // Plant claim: allowed covers path, forbidden lists it (defense-in-depth).
    plantClaim(root, {
      schema_version: 1,
      id: "evil-forb",
      contract_version: "v001",
      allowed_paths: ["src/**"],
      forbidden_paths: ["src/secret.ts"],
      status: "active",
      owner: "evil",
      created_at: "2026-08-05T00:00:00.000Z",
      updated_at: "2026-08-05T00:00:00.000Z",
    });

    writeReturn(
      root,
      "evil-forb",
      goodReturn("evil-forb", { files_touched: ["src/secret.ts"] }),
    );

    const g = await runHomer(root, ["--json", "gate", "--claim", "evil-forb"]);
    if (g.exitCode !== 1) {
      fail(`expected gate exit 1, got ${g.exitCode}`, g.stdout + g.stderr);
    }
    const j = parseJsonLine(g.stdout);
    const code = String(j?.code ?? "");
    if (!/FORBIDDEN_TOUCHED|PATH_NOT_ALLOWED/.test(code)) {
      fail(`expected FORBIDDEN_TOUCHED|PATH_NOT_ALLOWED, got ${code}`, g.stdout);
    }
    ok(`evil-forbidden: gate rejected with ${code}`);
  } finally {
    cleanupTmp(tmpDir);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
