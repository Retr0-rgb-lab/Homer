#!/usr/bin/env node
/**
 * Deterministic green wave (no LLM).
 * Spec: docs/specs/stress/03-cli-process.md §5 — scheme A' (acc-all only).
 *
 * Usage:
 *   node scripts/stress/run-wave.mjs --root <dir>
 *   node scripts/stress/run-wave.mjs --tmp
 *
 * Steps: init (if needed) → draft → freeze → claim src/** + tests/**
 *        → write returns (acc-all) → gate x2 → status (no active)
 * Exit 0 only if all steps pass.
 */
import { spawn } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const HOMER_BIN = join(REPO, "bin", "homer.js");
const GREEN_FIXTURE = join(
  REPO,
  "tests",
  "fixtures",
  "boards",
  "green-wave-2claim",
);

const L0 = `# L0
## 目标
Green wave dual claim
## 非目标
No real product work
## 关键决策
Scheme A' single acceptance acc-all
## 红线
No contract path edits
## 验收一句话
Both claims gate with acc-all
## 将 spawn 谁
claim-src and claim-tests
`;

const L1 = {
  schema_version: 1,
  version: "v001",
  title: "Green wave 2-claim",
  interfaces: [],
  acceptance: [
    { id: "acc-all", command: "echo ok", expect: { exit_code: 0 } },
  ],
  allowed_paths: ["src/**", "tests/**"],
  forbidden_paths: [".homer/contracts/**"],
  single_owner_paths: [],
};

/** Manual recursive copy (cpSync hard-aborts on some Windows + non-ASCII paths). */
function copyDirRecursive(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src)) {
    const from = join(src, name);
    const to = join(dest, name);
    const st = statSync(from);
    if (st.isDirectory()) copyDirRecursive(from, to);
    else if (st.isFile()) copyFileSync(from, to);
  }
}

function printHelp() {
  console.log(`Usage:
  node scripts/stress/run-wave.mjs --root <dir>
  node scripts/stress/run-wave.mjs --tmp

Runs a deterministic dual-claim green wave (acc-all only).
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

function runHomer(root, args, opts = {}) {
  return new Promise((resolvePromise, reject) => {
    const full = [HOMER_BIN, "--root", root, ...args];
    const child = spawn(process.execPath, full, {
      cwd: opts.cwd ?? root,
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
  if (r.stdout.trim()) console.log(r.stdout.trim());
  return r;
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
  let tmpDir = null;
  if (parsed.tmp) {
    tmpDir = mkdtempSync(join(tmpdir(), "homer-run-wave-"));
    root = tmpDir;
    console.log(`--tmp root: ${root}`);
  } else {
    root = resolve(parsed.root);
    mkdirSync(root, { recursive: true });
  }

  try {
    // 1. Prefer green-wave fixture copy for frozen board; else init + draft + freeze
    if (existsSync(join(root, ".homer", "contracts", "current.json"))) {
      console.log("existing frozen board; skipping init/freeze");
    } else if (existsSync(GREEN_FIXTURE)) {
      console.log("seeding from green-wave-2claim fixture");
      copyDirRecursive(GREEN_FIXTURE, root);
    } else {
      if (!existsSync(join(root, ".homer"))) {
        await mustHomer(root, ["init", "--hosts", "grok,kimi"], "init");
      }
      const draft = join(root, ".homer", "contracts", "_draft");
      mkdirSync(draft, { recursive: true });
      writeFileSync(join(draft, "L0.md"), L0);
      writeFileSync(join(draft, "L1.json"), `${JSON.stringify(L1, null, 2)}\n`);
      await mustHomer(
        root,
        ["freeze", "--approved-by", "run-wave"],
        "freeze",
      );
    }

    const current = JSON.parse(
      readFileSync(join(root, ".homer", "contracts", "current.json"), "utf8"),
    );
    const version = current.version;

    // 2. Two claims
    await mustHomer(
      root,
      [
        "claim",
        "--paths",
        "src/**",
        "--owner",
        "impl-src",
        "--id",
        "claim-src",
      ],
      "claim src",
    );
    await mustHomer(
      root,
      [
        "claim",
        "--paths",
        "tests/**",
        "--owner",
        "impl-tests",
        "--id",
        "claim-tests",
      ],
      "claim tests",
    );

    // 3. Returns with global acc-all
    const retSrc = {
      schema_version: 1,
      claim_id: "claim-src",
      contract_version: version,
      files_touched: ["src/wave.ts"],
      evidence: {
        commands: [
          {
            id: "acc-all",
            command: "echo ok",
            exit_code: 0,
            logged_at: new Date().toISOString(),
          },
        ],
      },
      decisions: [],
      open_questions: [],
    };
    const retTests = {
      ...retSrc,
      claim_id: "claim-tests",
      files_touched: ["tests/wave.test.ts"],
    };
    for (const [id, body] of [
      ["claim-src", retSrc],
      ["claim-tests", retTests],
    ]) {
      const dir = join(root, ".homer", "evidence", id);
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "return.json"),
        `${JSON.stringify(body, null, 2)}\n`,
      );
    }

    // 4. Gate both
    await mustHomer(root, ["gate", "--claim", "claim-src"], "gate claim-src");
    await mustHomer(
      root,
      ["gate", "--claim", "claim-tests"],
      "gate claim-tests",
    );

    // 5. Status: no active
    const st = await mustHomer(root, ["--json", "status"], "status");
    let payload = null;
    for (const line of st.stdout.split(/\r?\n/)) {
      const t = line.trim();
      if (t.startsWith("{")) {
        try {
          payload = JSON.parse(t);
          break;
        } catch {
          /* continue */
        }
      }
    }
    const active = payload?.active_claims ?? [];
    if (Array.isArray(active) && active.length > 0) {
      console.error("FAIL status: expected 0 active claims, got", active);
      process.exit(1);
    }
    console.log("OK run-wave: both claims gated, no active claims");
    process.exit(0);
  } finally {
    if (tmpDir) {
      try {
        rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
