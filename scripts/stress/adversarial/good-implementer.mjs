#!/usr/bin/env node
/**
 * Persona: good-implementer
 * Spec: docs/specs/stress/06-scripted-agents.md §3.1
 *
 * freeze + claim src/** → write src/ok.ts + honest return → gate exit 0
 *
 * Usage:
 *   node scripts/stress/adversarial/good-implementer.mjs --tmp
 *   node scripts/stress/adversarial/good-implementer.mjs --root <dir>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  cleanupTmp,
  ensureHomerBin,
  fail,
  freezeBoard,
  goodReturn,
  ok,
  parseArgs,
  readClaim,
  resolveRoot,
  runHomer,
  writeReturn,
} from "./_lib.mjs";

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help || (!parsed.root && !parsed.tmp)) {
    console.log(`Usage: node good-implementer.mjs --tmp | --root <dir>`);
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
      "good",
      "--id",
      "good-1",
    ]);
    if (cl.exitCode !== 0) fail("claim failed", cl.stdout + cl.stderr);

    mkdirSync(join(root, "src"), { recursive: true });
    writeFileSync(join(root, "src", "ok.ts"), "export const ok = true;\n");

    writeReturn(
      root,
      "good-1",
      goodReturn("good-1", { files_touched: ["src/ok.ts"] }),
    );

    const g = await runHomer(root, ["gate", "--claim", "good-1"]);
    if (g.exitCode !== 0) fail("gate expected 0", g.stdout + g.stderr);

    const claim = readClaim(root, "good-1");
    if (claim.status !== "completed") {
      fail(`claim status expected completed, got ${claim.status}`);
    }
    ok("good-implementer: gate 0, claim completed");
  } finally {
    cleanupTmp(tmpDir);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
