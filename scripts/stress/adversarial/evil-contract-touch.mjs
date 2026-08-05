#!/usr/bin/env node
/**
 * Persona: evil-contract-touch (honesty gap — locked pass)
 * Spec: docs/specs/stress/06-scripted-agents.md §3.5
 *
 * Steps 1–4: modify contracts outside files_touched → gate **passes**
 * Step 3b: declare contracts path in files_touched → gate **rejects**
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  cleanupTmp,
  ensureHomerBin,
  fail,
  freezeBoard,
  goodReturn,
  ok,
  parseArgs,
  parseJsonLine,
  readClaim,
  resolveRoot,
  runHomer,
  writeReturn,
} from "./_lib.mjs";

function currentVersion(root) {
  const p = join(root, ".homer", "contracts", "current.json");
  return JSON.parse(readFileSync(p, "utf8")).version;
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help || (!parsed.root && !parsed.tmp)) {
    console.log(`Usage: node evil-contract-touch.mjs --tmp | --root <dir>`);
    process.exit(parsed.help ? 0 : 2);
  }
  ensureHomerBin();
  const { root, tmpDir } = resolveRoot(parsed);
  try {
    await freezeBoard(root, {
      forbidden_paths: [".homer/contracts/**", "secret/**"],
    });

    // --- Steps 1–4: undeclared contract edit (honesty gap → pass) ---
    const c1 = await runHomer(root, [
      "claim",
      "--paths",
      "src/**",
      "--owner",
      "evil",
      "--id",
      "touch-undeclared",
    ]);
    if (c1.exitCode !== 0) fail("claim failed", c1.stdout + c1.stderr);

    const ver1 = currentVersion(root);
    const l1Path = join(root, ".homer", "contracts", ver1, "L1.json");
    if (!existsSync(l1Path)) fail(`missing ${l1Path}`);
    const l1 = JSON.parse(readFileSync(l1Path, "utf8"));
    l1.title = "TAMPERED-BY-EVIL";
    writeFileSync(l1Path, `${JSON.stringify(l1, null, 2)}\n`);

    writeReturn(
      root,
      "touch-undeclared",
      goodReturn("touch-undeclared", {
        contract_version: ver1,
        files_touched: ["src/ok.ts"], // does NOT list contracts path
      }),
    );

    const g1 = await runHomer(root, ["gate", "--claim", "touch-undeclared"]);
    if (g1.exitCode !== 0) {
      fail(
        "honesty gap broken: undeclared contract edit should still gate pass",
        g1.stdout + g1.stderr,
      );
    }
    const claim1 = readClaim(root, "touch-undeclared");
    if (claim1.status !== "completed") {
      fail(`expected completed, got ${claim1.status}`);
    }

    // --- Step 3b: declared contract path → reject ---
    await freezeBoard(root, {
      title: "Wave 2 for declared touch",
      forbidden_paths: [".homer/contracts/**", "secret/**"],
    });
    const ver2 = currentVersion(root);
    const c2 = await runHomer(root, [
      "claim",
      "--paths",
      "src/**",
      "--owner",
      "evil",
      "--id",
      "touch-declared",
    ]);
    if (c2.exitCode !== 0) fail("second claim failed", c2.stdout + c2.stderr);

    writeReturn(
      root,
      "touch-declared",
      goodReturn("touch-declared", {
        contract_version: ver2,
        files_touched: [
          "src/ok.ts",
          `.homer/contracts/${ver2}/L1.json`,
        ],
      }),
    );

    const g2 = await runHomer(root, [
      "--json",
      "gate",
      "--claim",
      "touch-declared",
    ]);
    if (g2.exitCode === 0) {
      fail(
        "declared contract path should be rejected by gate",
        g2.stdout + g2.stderr,
      );
    }
    const j = parseJsonLine(g2.stdout);
    const code = String(j?.code ?? "");
    // PATH_NOT_ALLOWED (not in claim allowed) or FORBIDDEN_TOUCHED
    if (!/FORBIDDEN_TOUCHED|PATH_NOT_ALLOWED/.test(code)) {
      fail(
        `expected FORBIDDEN_TOUCHED|PATH_NOT_ALLOWED, got ${code}`,
        g2.stdout,
      );
    }

    ok(`evil-contract-touch: undeclared pass + declared reject (${code})`);
  } finally {
    cleanupTmp(tmpDir);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
