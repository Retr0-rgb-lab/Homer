#!/usr/bin/env node
/**
 * Publish-readiness checks for @pelec/homer-pi (no Pi binary required).
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];

function fail(msg) {
  errors.push(msg);
}

function readJson(rel) {
  const abs = join(root, rel);
  if (!existsSync(abs)) {
    fail(`missing file: ${rel}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(abs, "utf8"));
  } catch (e) {
    fail(`invalid JSON ${rel}: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

const pkg = readJson("package.json");
if (pkg) {
  if (pkg.name !== "@pelec/homer-pi") {
    fail(`package.json name must be @pelec/homer-pi, got ${pkg.name}`);
  }
  if (pkg.private === true) {
    fail("package.json must not be private (gallery/publish)");
  }
  const keywords = Array.isArray(pkg.keywords) ? pkg.keywords : [];
  if (!keywords.includes("pi-package")) {
    fail('keywords must include "pi-package" for pi.dev/packages gallery');
  }
  if (!pkg.pi || typeof pkg.pi !== "object") {
    fail("package.json must declare a pi manifest object");
  } else {
    if (!Array.isArray(pkg.pi.extensions) || pkg.pi.extensions.length === 0) {
      fail("pi.extensions must be a non-empty array");
    }
    if (!Array.isArray(pkg.pi.skills) || pkg.pi.skills.length === 0) {
      fail("pi.skills must be a non-empty array");
    }
  }
  const deps = pkg.dependencies ?? {};
  if (!deps["@pelec/homer"]) {
    fail("dependencies must include @pelec/homer");
  }
  const peers = pkg.peerDependencies ?? {};
  for (const p of [
    "@earendil-works/pi-coding-agent",
    "@earendil-works/pi-ai",
    "typebox",
  ]) {
    if (!(p in peers)) {
      fail(`peerDependencies should list ${p}`);
    }
  }
}

const requiredPaths = [
  "LICENSE",
  "README.md",
  "extensions/homer.ts",
  "extensions/lib/run-homer.ts",
  "skills/homer-orchestrate/SKILL.md",
  "skills/homer-implementer/SKILL.md",
];

for (const rel of requiredPaths) {
  if (!existsSync(join(root, rel))) {
    fail(`missing required path: ${rel}`);
  }
}

if (errors.length) {
  console.error("check-manifest FAILED:");
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}

console.log("check-manifest OK (@pelec/homer-pi)");
process.exit(0);
