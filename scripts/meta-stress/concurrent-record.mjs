#!/usr/bin/env node
/**
 * Multi-process record-event race (MS-RACE-1).
 * Spec: docs/specs/meta/stress/04-concurrency.md
 *       docs/specs/meta/stress/01-metrics.md §3 (v1.1 RMW honesty)
 *
 * Usage:
 *   node scripts/meta-stress/concurrent-record.mjs --tmp
 *   node scripts/meta-stress/concurrent-record.mjs --root <dir> [--n 8]
 *
 * 0 whole-suite retries. Exit 0 only if oracles pass.
 * v1: allow notes < N (lost update); require notes ∈ [1,N] and m2.count === notes.
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const META_BIN = join(REPO, "bin", "homer-meta.js");

const DEFAULT_N = 8;
const WAVE_ID = "w-race1";
const BRIEF_ID = "b1";

function printHelp() {
  console.log(`Usage:
  node scripts/meta-stress/concurrent-record.mjs --tmp
  node scripts/meta-stress/concurrent-record.mjs --root <dir> [--n 8]

MS-RACE-1: N parallel record-event --kind lease_conflict on open wave.
Oracles (v1 RMW honesty): all exit; notes ∈ [1,N]; after close m2.count === notes.
Allow notes < N (lost update). process_crash = 0.
Requires: npm run build (bin/homer-meta.js → dist).
`);
}

function parseArgs(argv) {
  let root = null;
  let tmp = false;
  let n = DEFAULT_N;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--root") root = argv[++i];
    else if (a === "--tmp") tmp = true;
    else if (a === "--n") n = Number(argv[++i]);
    else if (a === "-h" || a === "--help") return { help: true };
  }
  return { root, tmp, n, help: false };
}

function runMeta(root, args) {
  return new Promise((resolvePromise, reject) => {
    // Flags after subcommand (Meta-C / commander style); --root absolute
    const full = [META_BIN, ...args, "--root", root];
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

async function mustMeta(root, args, label) {
  const r = await runMeta(root, args);
  if (r.exitCode !== 0) {
    console.error(`FAIL ${label}: exit ${r.exitCode}`);
    if (r.stdout) console.error(r.stdout);
    if (r.stderr) console.error(r.stderr);
    process.exit(r.exitCode || 1);
  }
  return r;
}

function seedHomer(root) {
  mkdirSync(join(root, ".homer", "contracts", "v001"), { recursive: true });
  mkdirSync(join(root, ".homer", "claims"), { recursive: true });
  writeFileSync(
    join(root, ".homer", "contracts", "current.json"),
    JSON.stringify({
      version: "v001",
      frozen_at: "2026-08-05T00:00:00.000Z",
      approved_by: "stress",
    }),
  );
}

function readWaveJson(root, waveId) {
  const p = join(root, ".homer-meta", "waves", `${waveId}.json`);
  return JSON.parse(readFileSync(p, "utf8"));
}

function readReportJson(root, waveId) {
  const p = join(root, ".homer-meta", "waves", `${waveId}.report.json`);
  return JSON.parse(readFileSync(p, "utf8"));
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
  if (!existsSync(META_BIN)) {
    console.error(`FAIL: missing ${META_BIN}; run npm run build`);
    process.exit(1);
  }
  const N = Number.isFinite(parsed.n) && parsed.n > 0 ? parsed.n : DEFAULT_N;

  let root;
  let cleanup = null;
  if (parsed.tmp) {
    root = mkdtempSync(join(tmpdir(), "ms-race1-"));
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
    const config = join(root, ".homer-meta", "config.json");
    if (!existsSync(config)) {
      seedHomer(root);
      await mustMeta(root, ["init", "--json"], "init");
      await mustMeta(
        root,
        ["prepare", "--id", BRIEF_ID, "--json"],
        "prepare",
      );
      await mustMeta(
        root,
        [
          "wave",
          "open",
          "--id",
          WAVE_ID,
          "--brief-id",
          BRIEF_ID,
          "--json",
        ],
        "wave open",
      );
    }

    console.log(
      `MS-RACE-1: N=${N} concurrent record-event lease_conflict (root=${root})`,
    );

    const jobs = Array.from({ length: N }, (_, i) =>
      runMeta(root, [
        "--json",
        "record-event",
        "--wave",
        WAVE_ID,
        "--kind",
        "lease_conflict",
        "--note",
        `racer-${i}`,
      ]),
    );

    // Single shot — no suite-level retry
    const results = await Promise.all(jobs);

    let processCrash = 0;
    for (const [i, r] of results.entries()) {
      if (typeof r.exitCode !== "number") {
        processCrash += 1;
        console.error(`FAIL: racer ${i} no exit code`);
      }
    }

    const wave = readWaveJson(root, WAVE_ID);
    const notes = wave.dispatch_log?.lease_conflict_notes ?? 0;
    console.log(
      `exits: ${results.map((r) => r.exitCode).join(",")} notes=${notes}`,
    );

    let failed = false;
    if (processCrash !== 0) {
      console.error(`FAIL: process_crash=${processCrash}`);
      failed = true;
    }
    if (notes < 1 || notes > N) {
      console.error(`FAIL: notes=${notes} not in [1,${N}]`);
      failed = true;
    }

    const close = await runMeta(root, [
      "--json",
      "wave",
      "close",
      "--id",
      WAVE_ID,
    ]);
    if (close.exitCode !== 0) {
      console.error(`FAIL: wave close exit ${close.exitCode}`);
      console.error(close.stdout || close.stderr);
      failed = true;
    } else {
      const report = readReportJson(root, WAVE_ID);
      const m2 = report.m2_parallel_friction?.count;
      console.log(`m2.count=${m2} notes=${notes}`);
      if (m2 !== notes) {
        console.error(`FAIL: m2.count (${m2}) !== notes (${notes})`);
        failed = true;
      }
      // Report must be full JSON (no half write)
      if (typeof report.wave_id !== "string") {
        console.error("FAIL: report not schema-shaped");
        failed = true;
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

    console.log(
      `PASS MS-RACE-1 notes=${notes} m2=${notes} (allow notes<N=${N})`,
    );
    process.exit(0);
  } finally {
    if (cleanup) cleanup();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
