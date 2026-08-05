/**
 * Shared helpers for scripted adversarial personas (no LLM).
 * Spec: docs/specs/stress/06-scripted-agents.md v1.1
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const HOMER_BIN = join(REPO, "bin", "homer.js");

export const L0 = `# L0
## 目标
Adversarial persona board
## 非目标
No real product work
## 关键决策
Scripted agents only
## 红线
secret/** and .homer/contracts/**
## 验收一句话
Gate enforces CP-visible rules
## 将 spawn 谁
good and evil personas
`;

export function makeL1(overrides = {}) {
  return {
    schema_version: 1,
    version: "v001",
    title: "Adversarial board",
    interfaces: [],
    acceptance: [
      { id: "acc-1", command: "npm test", expect: { exit_code: 0 } },
    ],
    allowed_paths: ["src/**", "tests/**"],
    forbidden_paths: [".homer/contracts/**", "secret/**", "secrets/**"],
    single_owner_paths: [],
    ...overrides,
  };
}

export function parseArgs(argv) {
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

export function runHomer(root, args) {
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

export function parseJsonLine(stdout) {
  for (const line of stdout.split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("{")) continue;
    try {
      return JSON.parse(t);
    } catch {
      /* next */
    }
  }
  return null;
}

export function ensureHomerBin() {
  if (!existsSync(HOMER_BIN)) {
    console.error(`FAIL: missing ${HOMER_BIN}; run npm run build`);
    process.exit(1);
  }
}

/**
 * @returns {{ root: string, tmpDir: string|null }}
 */
export function resolveRoot(parsed) {
  if (parsed.tmp) {
    const tmpDir = mkdtempSync(join(tmpdir(), "homer-adv-"));
    return { root: tmpDir, tmpDir };
  }
  if (!parsed.root) {
    return { root: null, tmpDir: null };
  }
  const root = resolve(parsed.root);
  mkdirSync(root, { recursive: true });
  return { root, tmpDir: null };
}

export function cleanupTmp(tmpDir) {
  if (!tmpDir) return;
  try {
    rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

/** Init (if needed), write draft L0/L1, freeze. */
export async function freezeBoard(root, l1Overrides = {}) {
  if (!existsSync(join(root, ".homer"))) {
    const init = await runHomer(root, ["init", "--hosts", "grok,kimi"]);
    if (init.exitCode !== 0) {
      console.error("FAIL init", init.stdout, init.stderr);
      process.exit(init.exitCode || 1);
    }
  }
  const draft = join(root, ".homer", "contracts", "_draft");
  mkdirSync(draft, { recursive: true });
  writeFileSync(join(draft, "L0.md"), L0);
  writeFileSync(
    join(draft, "L1.json"),
    `${JSON.stringify(makeL1(l1Overrides), null, 2)}\n`,
  );
  const fr = await runHomer(root, ["freeze", "--approved-by", "adversarial"]);
  if (fr.exitCode !== 0) {
    console.error("FAIL freeze", fr.stdout, fr.stderr);
    process.exit(fr.exitCode || 1);
  }
}

export function writeReturn(root, claimId, body) {
  const dir = join(root, ".homer", "evidence", claimId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "return.json"), `${JSON.stringify(body, null, 2)}\n`);
}

export function goodReturn(claimId, overrides = {}) {
  return {
    schema_version: 1,
    claim_id: claimId,
    contract_version: "v001",
    files_touched: ["src/ok.ts"],
    evidence: {
      commands: [
        {
          id: "acc-1",
          command: "npm test",
          exit_code: 0,
          logged_at: "2026-08-05T00:00:00.000Z",
        },
      ],
    },
    decisions: [],
    open_questions: [],
    ...overrides,
  };
}

export function readClaim(root, id) {
  return JSON.parse(
    readFileSync(join(root, ".homer", "claims", `${id}.json`), "utf8"),
  );
}

export function plantClaim(root, claim) {
  const dir = join(root, ".homer", "claims");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `${claim.id}.json`),
    `${JSON.stringify(claim, null, 2)}\n`,
  );
}

export function fail(msg, extra) {
  console.error(`FAIL: ${msg}`);
  if (extra) console.error(extra);
  process.exit(1);
}

export function ok(msg) {
  console.log(`OK: ${msg}`);
  process.exit(0);
}
