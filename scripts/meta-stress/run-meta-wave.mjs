#!/usr/bin/env node
/**
 * One-shot Homer + meta coupled loop for CI.
 * Spec: docs/specs/meta/stress/10-coupled-loop.md §3 (MS-COUPLED-7)
 *
 * Usage:
 *   node scripts/meta-stress/run-meta-wave.mjs --tmp
 *   node scripts/meta-stress/run-meta-wave.mjs --root <dir>
 *
 * Steps: seed green board → init meta → prepare → open → synthetic outcomes → close → validate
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
const META_BIN = join(REPO, "bin", "homer-meta.js");
const GREEN_FIXTURE = join(
  REPO,
  "tests",
  "fixtures",
  "boards",
  "green-wave-2claim",
);

const L0 = `# L0
## 目标
Meta wave coupled loop
## 非目标
No real product work
## 关键决策
Scheme A' single acceptance acc-all
## 红线
No contract path edits
## 验收一句话
Meta close after synthetic outcomes
## 将 spawn 谁
claim-src and claim-tests
`;

const L1 = {
  schema_version: 1,
  version: "v001",
  title: "Meta wave coupled",
  interfaces: [],
  acceptance: [
    { id: "acc-all", command: "echo ok", expect: { exit_code: 0 } },
  ],
  allowed_paths: ["src/**", "tests/**"],
  forbidden_paths: [".homer/contracts/**"],
  single_owner_paths: [],
};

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
  node scripts/meta-stress/run-meta-wave.mjs --root <dir>
  node scripts/meta-stress/run-meta-wave.mjs --tmp

prepare → open → synthetic outcomes → close → validate
Requires: npm run build (bin/homer.js + bin/homer-meta.js → dist).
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

function runNode(bin, args, cwd) {
  return new Promise((resolvePromise, reject) => {
    const full = [bin, ...args];
    const child = spawn(process.execPath, full, {
      cwd,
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

function runHomer(root, args) {
  return runNode(HOMER_BIN, ["--root", root, ...args], root);
}

function runMeta(root, args) {
  // Meta-C style: flags after subcommand; --root appended
  return runNode(META_BIN, [...args, "--root", root], root);
}

async function must(label, fn) {
  const r = await fn();
  if (r.exitCode !== 0) {
    console.error(`FAIL ${label}: exit ${r.exitCode}`);
    if (r.stdout) console.error(r.stdout);
    if (r.stderr) console.error(r.stderr);
    process.exit(r.exitCode || 1);
  }
  if (r.stdout.trim()) console.log(r.stdout.trim());
  return r;
}

function parseJsonOut(stdout) {
  for (const line of stdout.split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("{")) continue;
    try {
      return JSON.parse(t);
    } catch {
      /* continue */
    }
  }
  return null;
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
  if (!existsSync(HOMER_BIN) || !existsSync(META_BIN)) {
    console.error("FAIL: missing bin; run npm run build");
    process.exit(1);
  }

  let root;
  let tmpDir = null;
  if (parsed.tmp) {
    tmpDir = mkdtempSync(join(tmpdir(), "homer-meta-wave-"));
    root = tmpDir;
    console.log(`--tmp root: ${root}`);
  } else {
    root = resolve(parsed.root);
    mkdirSync(root, { recursive: true });
  }

  const contractBefore = (() => {
    const p = join(root, ".homer", "contracts", "current.json");
    if (!existsSync(p)) return null;
    return {
      mtimeMs: statSync(p).mtimeMs,
      content: readFileSync(p, "utf8"),
    };
  })();

  try {
    // 1. Seed frozen green board
    if (existsSync(join(root, ".homer", "contracts", "current.json"))) {
      console.log("existing frozen board; skipping init/freeze");
    } else if (existsSync(GREEN_FIXTURE)) {
      console.log("seeding from green-wave-2claim fixture");
      copyDirRecursive(GREEN_FIXTURE, root);
    } else {
      if (!existsSync(join(root, ".homer"))) {
        await must("init", () =>
          runHomer(root, ["init", "--hosts", "grok,kimi"]),
        );
      }
      const draft = join(root, ".homer", "contracts", "_draft");
      mkdirSync(draft, { recursive: true });
      writeFileSync(join(draft, "L0.md"), L0);
      writeFileSync(join(draft, "L1.json"), `${JSON.stringify(L1, null, 2)}\n`);
      await must("freeze", () =>
        runHomer(root, ["freeze", "--approved-by", "run-meta-wave"]),
      );
    }

    const current = JSON.parse(
      readFileSync(join(root, ".homer", "contracts", "current.json"), "utf8"),
    );
    const version = current.version;
    const snapAfterFreeze = {
      mtimeMs: statSync(join(root, ".homer", "contracts", "current.json"))
        .mtimeMs,
      content: readFileSync(
        join(root, ".homer", "contracts", "current.json"),
        "utf8",
      ),
    };
    void contractBefore;

    // 2. Dual claims (ignore if already exist from fixture)
    for (const [id, paths, owner] of [
      ["claim-src", "src/**", "impl-src"],
      ["claim-tests", "tests/**", "impl-tests"],
    ]) {
      const claimPath = join(root, ".homer", "claims", `${id}.json`);
      if (existsSync(claimPath)) {
        console.log(`claim ${id} already present`);
        continue;
      }
      await must(`claim ${id}`, () =>
        runHomer(root, [
          "claim",
          "--paths",
          paths,
          "--owner",
          owner,
          "--id",
          id,
        ]),
      );
    }

    // 3. Returns + gate both (optional green path; synthetic outcomes still work if gate skipped)
    for (const [id, files] of [
      ["claim-src", ["src/wave.ts"]],
      ["claim-tests", ["tests/wave.test.ts"]],
    ]) {
      const retDir = join(root, ".homer", "evidence", id);
      mkdirSync(retDir, { recursive: true });
      const retFile = join(retDir, "return.json");
      if (!existsSync(retFile)) {
        writeFileSync(
          retFile,
          `${JSON.stringify(
            {
              schema_version: 1,
              claim_id: id,
              contract_version: version,
              files_touched: files,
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
            },
            null,
            2,
          )}\n`,
        );
      }
      const claim = JSON.parse(
        readFileSync(join(root, ".homer", "claims", `${id}.json`), "utf8"),
      );
      if (claim.status === "active") {
        await must(`gate ${id}`, () =>
          runHomer(root, ["gate", "--claim", id]),
        );
      }
    }

    // 4. Meta: init → prepare → open → outcomes → close → validate
    if (!existsSync(join(root, ".homer-meta", "config.json"))) {
      await must("meta init", () => runMeta(root, ["init", "--json"]));
    }
    await must("meta prepare", () =>
      runMeta(root, ["prepare", "--id", "b-meta", "--json"]),
    );
    await must("meta wave open", () =>
      runMeta(root, [
        "wave",
        "open",
        "--id",
        "w-meta",
        "--brief-id",
        "b-meta",
        "--claims",
        "claim-src,claim-tests",
        "--json",
      ]),
    );

    for (const id of ["claim-src", "claim-tests"]) {
      await must(`record-outcome ${id}`, () =>
        runMeta(root, [
          "record-outcome",
          "--claim",
          id,
          "--wave",
          "w-meta",
          "--json",
        ]),
      );
    }

    // Optional synthetic failed outcome path is skipped when both gates passed;
    // report still gets m1/m2/m3 structure on close.
    const close = await must("meta wave close", () =>
      runMeta(root, ["wave", "close", "--id", "w-meta", "--json"]),
    );
    const closeJson = parseJsonOut(close.stdout);
    if (!closeJson?.report?.m1_repeat_failure || !closeJson?.report?.m2_parallel_friction || !closeJson?.report?.m3_recovery) {
      console.error("FAIL: close report missing m1/m2/m3");
      process.exit(1);
    }

    await must("meta validate", () => runMeta(root, ["validate", "--json"]));

    // Contracts must not be rewritten by meta
    const after = {
      mtimeMs: statSync(join(root, ".homer", "contracts", "current.json"))
        .mtimeMs,
      content: readFileSync(
        join(root, ".homer", "contracts", "current.json"),
        "utf8",
      ),
    };
    if (after.content !== snapAfterFreeze.content) {
      console.error("FAIL: contracts/current.json content changed by meta loop");
      process.exit(1);
    }
    if (after.mtimeMs !== snapAfterFreeze.mtimeMs) {
      console.error(
        "FAIL: contracts/current.json mtime changed (contract_write_violations)",
      );
      process.exit(1);
    }

    console.log("OK run-meta-wave: prepare→open→outcomes→close→validate");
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

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
