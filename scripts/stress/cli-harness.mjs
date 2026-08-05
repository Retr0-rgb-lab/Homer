#!/usr/bin/env node
/**
 * Thin process wrapper around bin/homer.js for stress scripts.
 *
 * Usage:
 *   node scripts/stress/cli-harness.mjs --root DIR [--json] -- <command> ...
 *   node scripts/stress/cli-harness.mjs --root DIR --json -- claim --paths src/a.ts --owner o
 *
 * Exit code = child exit code. Missing args → help, exit 2.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const HOMER_BIN = join(REPO, "bin", "homer.js");

function printHelp() {
  console.error(`Usage:
  node scripts/stress/cli-harness.mjs --root <dir> [--json] -- <homer-args...>

Examples:
  node scripts/stress/cli-harness.mjs --root /tmp/board -- version
  node scripts/stress/cli-harness.mjs --root /tmp/board --json -- claim --paths src/** --owner o --id c1
`);
}

function parseArgs(argv) {
  let root = null;
  let json = false;
  const rest = [];
  let afterSep = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (afterSep) {
      rest.push(a);
      continue;
    }
    if (a === "--") {
      afterSep = true;
      continue;
    }
    if (a === "--root") {
      root = argv[++i];
      continue;
    }
    if (a === "--json") {
      json = true;
      continue;
    }
    if (a === "-h" || a === "--help") {
      return { help: true };
    }
    // Allow bare trailing args without --
    rest.push(a);
  }
  return { root, json, rest, help: false };
}

const parsed = parseArgs(process.argv.slice(2));
if (parsed.help || !parsed.root || !parsed.rest?.length) {
  printHelp();
  process.exit(2);
}

const root = resolve(parsed.root);
if (!existsSync(HOMER_BIN)) {
  console.error(`FAIL: missing ${HOMER_BIN}; run npm run build`);
  process.exit(1);
}

const childArgs = [HOMER_BIN, "--root", root];
if (parsed.json) childArgs.push("--json");
childArgs.push(...parsed.rest);

const child = spawn(process.execPath, childArgs, {
  stdio: "inherit",
  windowsHide: true,
});

child.on("error", (err) => {
  console.error(err);
  process.exit(1);
});

child.on("close", (code) => {
  process.exit(code ?? 1);
});
