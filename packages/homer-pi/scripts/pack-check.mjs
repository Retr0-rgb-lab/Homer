#!/usr/bin/env node
/**
 * Run `npm pack --dry-run` with cwd=package root.
 * (On some npm/Windows combos, `npm pack --prefix …` packs the wrong package.)
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const r = spawnSync("npm", ["pack", "--dry-run"], {
  cwd: pkgRoot,
  encoding: "utf8",
  shell: process.platform === "win32",
});

const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
process.stdout.write(out);

if (r.status !== 0) {
  process.exit(r.status ?? 1);
}

if (!out.includes("@pelec/homer-pi") || !out.includes("pelec-homer-pi-")) {
  console.error("pack-check FAILED: tarball is not @pelec/homer-pi");
  process.exit(1);
}

console.log("pack-check OK");
process.exit(0);
