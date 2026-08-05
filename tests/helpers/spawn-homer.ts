/**
 * Process-level Homer CLI harness.
 * Spec: docs/specs/stress/03-cli-process.md
 *
 * Spawns `node bin/homer.js --root <root> ...args` (requires `npm run build`).
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

const HOMER_BIN = join(REPO_ROOT, "bin", "homer.js");
const DEFAULT_TIMEOUT_MS = 30_000;

export function repoRoot(): string {
  return REPO_ROOT;
}

export function homerBinPath(): string {
  return HOMER_BIN;
}

export interface SpawnHomerResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface SpawnHomerOpts {
  root: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  /** Kill after this many ms (default 30s). */
  timeoutMs?: number;
}

/**
 * Run Homer as a real child process.
 * Injects `--root <opts.root>` before `args`. Does not use a shell.
 */
export async function spawnHomer(
  args: string[],
  opts: SpawnHomerOpts,
): Promise<SpawnHomerResult> {
  if (!existsSync(HOMER_BIN)) {
    throw new Error(`homer bin missing at ${HOMER_BIN}; run npm run build`);
  }

  const cwd = opts.cwd ?? opts.root;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fullArgs = [HOMER_BIN, "--root", opts.root, ...args];
  const env = opts.env
    ? { ...process.env, ...opts.env }
    : { ...process.env };

  return new Promise<SpawnHomerResult>((resolve, reject) => {
    const child = spawn(process.execPath, fullArgs, {
      cwd,
      env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const timer = setTimeout(() => {
      try {
        child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
      setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          /* ignore */
        }
      }, 1000).unref?.();
      finish(() => {
        reject(
          new Error(
            `spawnHomer timed out after ${timeoutMs}ms: node ${fullArgs.join(" ")}`,
          ),
        );
      });
    }, timeoutMs);

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (err) => {
      finish(() => reject(err));
    });

    child.on("close", (code) => {
      finish(() =>
        resolve({
          exitCode: code ?? 1,
          stdout,
          stderr,
        }),
      );
    });
  });
}

/** Parse first JSON object line from stdout (for --json). */
export function parseJsonLine(stdout: string): Record<string, unknown> | null {
  for (const line of stdout.split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("{")) continue;
    try {
      return JSON.parse(t) as Record<string, unknown>;
    } catch {
      /* try next line */
    }
  }
  return null;
}
