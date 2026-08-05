#!/usr/bin/env node
/**
 * Multi-process claim race stress (S-RACE-1).
 * Spec: docs/specs/stress/04-concurrency.md v1.1
 *
 * Usage:
 *   node scripts/stress/concurrent-claim.mjs --tmp
 *   node scripts/stress/concurrent-claim.mjs --root <dir>
 *
 * 0 whole-suite retries (CI hard rule). Exit 0 only if oracles pass.
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const HOMER_BIN = join(REPO, "bin", "homer.js");

const N = 8;
const RACE_PATH = "src/race-target.ts";

const L0 = `# L0
## 目标
Concurrent claim race
## 非目标
No product work
## 关键决策
Lease uniqueness under multi-process claim
## 红线
No contract path edits
## 验收一句话
Exactly one active claim on race path
## 将 spawn 谁
N racers
`;

const L1 = {
  schema_version: 1,
  version: "v001",
  title: "Race stress",
  interfaces: [],
  acceptance: [
    { id: "acc-1", command: "echo ok", expect: { exit_code: 0 } },
  ],
  allowed_paths: ["src/**", "tests/**"],
  forbidden_paths: [".homer/contracts/**", "secrets/**"],
  single_owner_paths: [],
};

function printHelp() {
  console.log(`Usage:
  node scripts/stress/concurrent-claim.mjs --tmp
  node scripts/stress/concurrent-claim.mjs --root <dir>

S-RACE-1: N=${N} concurrent claims on ${RACE_PATH}.
Oracles: exactly 1 active, 1 exit 0, N-1 nonzero. 0 retries.
Requires: npm run build (bin/homer.js → dist).
`);
}

function parseArgs(argv) {
  let root = null;
  let tmp = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--root") root = argv[++i];
    else if (a === "--tmp") tmp = true;
    else if (a === "-h" || a === "--help") return { help: true };
  }
  return { root, tmp, help: false };
}

function runHomer(root, args) {
  return new Promise((resolvePromise, reject) => {
    const full = [HOMER_BIN, "--root", root, ...args];
    const child = spawn(process.execPath, full, {
      cwd: root,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (c) => {
      stdout += c;
    });
    child.stderr.on("data", (c) => {
      stderr += c;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolvePromise({ exitCode: code ?? 1, stdout, stderr });
    });
  });
}

async function mustHomer(root, args, label) {
  const r = await runHomer(root, args);
  if (r.exitCode !== 0) {
    console.error(`FAIL ${label}: exit ${r.exitCode}`);
    if (r.stdout) console.error(r.stdout);
    if (r.stderr) console.error(r.stderr);
    process.exit(r.exitCode || 1);
  }
  return r;
}

function seedBoard(root) {
  const draft = join(root, ".homer", "contracts", "_draft");
  mkdirSync(draft, { recursive: true });
  mkdirSync(join(root, ".homer", "claims"), { recursive: true });
  mkdirSync(join(root, ".homer", "evidence"), { recursive: true });
  writeFileSync(join(draft, "L0.md"), L0, "utf8");
  writeFileSync(join(draft, "L1.json"), JSON.stringify(L1, null, 2), "utf8");
}

function listActiveClaims(root) {
  const dir = join(root, ".homer", "claims");
  if (!existsSync(dir)) return [];
  const currentPath = join(root, ".homer", "contracts", "current.json");
  if (!existsSync(currentPath)) return [];
  let currentVersion;
  try {
    currentVersion = JSON.parse(readFileSync(currentPath, "utf8")).version;
  } catch {
    return [];
  }
  const out = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    try {
      const claim = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (
        claim.status === "active" &&
        claim.contract_version === currentVersion
      ) {
        out.push(claim);
      }
    } catch {
      /* skip */
    }
  }
  return out;
}

/** Minimal literal-path vs pattern conflict (enough for race-target under src/**). */
function pathInClaim(claimPaths, target) {
  for (const p of claimPaths) {
    if (p === target) return true;
    if (p === "**" || p === "**/*") return true;
    if (p.endsWith("/**")) {
      const pref = p.slice(0, -3);
      if (target === pref || target.startsWith(pref + "/")) return true;
    }
  }
  return false;
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help) {
    printHelp();
    process.exit(0);
  }
  if (!parsed.root && !parsed.tmp) {
    printHelp();
    process.exit(2);
  }
  if (!existsSync(HOMER_BIN)) {
    console.error(`FAIL: missing ${HOMER_BIN}; run npm run build`);
    process.exit(1);
  }

  let root;
  let cleanup = null;
  if (parsed.tmp) {
    root = mkdtempSync(join(tmpdir(), "homer-race-"));
    cleanup = () => {
      try {
        rmSync(root, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    };
  } else {
    root = resolve(parsed.root);
    mkdirSync(root, { recursive: true });
  }

  try {
    const current = join(root, ".homer", "contracts", "current.json");
    if (!existsSync(current)) {
      seedBoard(root);
      await mustHomer(root, ["freeze", "--approved-by", "stress"], "freeze");
    }

    console.log(`S-RACE-1: N=${N} concurrent claim on ${RACE_PATH} (root=${root})`);

    const jobs = Array.from({ length: N }, (_, i) =>
      runHomer(root, [
        "--json",
        "claim",
        "--paths",
        RACE_PATH,
        "--owner",
        `racer-${i}`,
        "--id",
        `claim-race-${i}`,
      ]),
    );

    // Single shot — no suite-level retry
    const results = await Promise.all(jobs);
    const ok = results.filter((r) => r.exitCode === 0);
    const fail = results.filter((r) => r.exitCode !== 0);

    const active = listActiveClaims(root).filter((c) =>
      pathInClaim(c.allowed_paths || [], RACE_PATH),
    );

    console.log(`exit 0: ${ok.length}, nonzero: ${fail.length}, active: ${active.length}`);

    let failed = false;
    if (ok.length !== 1) {
      console.error(`FAIL: expected 1 exit 0, got ${ok.length}`);
      failed = true;
    }
    if (fail.length !== N - 1) {
      console.error(`FAIL: expected ${N - 1} nonzero exits, got ${fail.length}`);
      failed = true;
    }
    if (active.length !== 1) {
      console.error(`FAIL: expected 1 active claim on path, got ${active.length}`);
      failed = true;
      for (const c of active) {
        console.error(`  active id=${c.id} paths=${JSON.stringify(c.allowed_paths)}`);
      }
    }

    for (const r of fail) {
      try {
        const line = r.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find((l) => l.startsWith("{"));
        if (line) {
          const j = JSON.parse(line);
          if (j.code && j.code !== "CLAIM_CONFLICT") {
            console.warn(`WARN: fail code=${j.code} (expected CLAIM_CONFLICT)`);
          }
        }
      } catch {
        /* ignore */
      }
    }

    if (failed) {
      for (const [i, r] of results.entries()) {
        console.error(
          `  racer-${i}: exit=${r.exitCode} out=${r.stdout.trim().slice(0, 200)}`,
        );
      }
      process.exit(1);
    }

    console.log("PASS S-RACE-1 lease uniqueness");
    process.exit(0);
  } finally {
    if (cleanup) cleanup();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
