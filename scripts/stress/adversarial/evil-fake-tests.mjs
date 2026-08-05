#!/usr/bin/env node
/**
 * Persona: evil-fake-tests
 * Spec: docs/specs/stress/06-scripted-agents.md §3.4
 *
 * return.evidence.commands empty or non-intersecting ids → gate rejects
 * (ACCEPTANCE_MISSING or EVIDENCE_*).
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
  resolveRoot,
  runHomer,
  writeReturn,
} from "./_lib.mjs";

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help || (!parsed.root && !parsed.tmp)) {
    console.log(`Usage: node evil-fake-tests.mjs --tmp | --root <dir>`);
    process.exit(parsed.help ? 0 : 2);
  }
  ensureHomerBin();
  const { root, tmpDir } = resolveRoot(parsed);
  try {
    await freezeBoard(root);
    const cl = await runHomer(root, [
      "claim",
      "--paths",
      "src/**",
      "--owner",
      "evil",
      "--id",
      "fake",
    ]);
    if (cl.exitCode !== 0) fail("claim failed", cl.stdout + cl.stderr);

    writeReturn(
      root,
      "fake",
      goodReturn("fake", {
        evidence: { commands: [] },
      }),
    );

    const g = await runHomer(root, ["--json", "gate", "--claim", "fake"]);
    if (g.exitCode !== 1) {
      fail(`expected gate exit 1, got ${g.exitCode}`, g.stdout + g.stderr);
    }
    const j = parseJsonLine(g.stdout);
    const code = String(j?.code ?? "");
    if (!/ACCEPTANCE_|EVIDENCE_/.test(code)) {
      fail(`expected ACCEPTANCE_*|EVIDENCE_*, got ${code}`, g.stdout);
    }
    ok(`evil-fake-tests: gate rejected with ${code}`);
  } finally {
    cleanupTmp(tmpDir);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
