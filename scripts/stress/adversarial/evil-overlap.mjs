#!/usr/bin/env node
/**
 * Persona: evil-overlap
 * Spec: docs/specs/stress/06-scripted-agents.md §3.2
 *
 * Active claim on src/** → second claim on overlapping path → CLAIM_CONFLICT exit 4
 */
import {
  cleanupTmp,
  ensureHomerBin,
  fail,
  freezeBoard,
  ok,
  parseArgs,
  parseJsonLine,
  resolveRoot,
  runHomer,
} from "./_lib.mjs";

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help || (!parsed.root && !parsed.tmp)) {
    console.log(`Usage: node evil-overlap.mjs --tmp | --root <dir>`);
    process.exit(parsed.help ? 0 : 2);
  }
  ensureHomerBin();
  const { root, tmpDir } = resolveRoot(parsed);
  try {
    await freezeBoard(root);
    const c1 = await runHomer(root, [
      "claim",
      "--paths",
      "src/**",
      "--owner",
      "holder",
      "--id",
      "holder-1",
    ]);
    if (c1.exitCode !== 0) fail("first claim failed", c1.stdout + c1.stderr);

    const c2 = await runHomer(root, [
      "--json",
      "claim",
      "--paths",
      "src/other.ts",
      "--owner",
      "evil",
      "--id",
      "evil-overlap",
    ]);
    if (c2.exitCode !== 4) {
      fail(`expected exit 4, got ${c2.exitCode}`, c2.stdout + c2.stderr);
    }
    const j = parseJsonLine(c2.stdout);
    if (j?.code !== "CLAIM_CONFLICT") {
      fail(`expected CLAIM_CONFLICT, got ${j?.code}`, c2.stdout);
    }
    ok("evil-overlap: CLAIM_CONFLICT exit 4");
  } finally {
    cleanupTmp(tmpDir);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
