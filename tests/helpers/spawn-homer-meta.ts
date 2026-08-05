/**
 * Process-level homer-meta CLI harness.
 * Spec: docs/specs/meta/stress/03-cli-process.md
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const META_BIN = join(REPO_ROOT, "bin", "homer-meta.js");
const DEFAULT_TIMEOUT_MS = 30_000;

export function metaBinPath(): string {
  return META_BIN;
}

export interface SpawnMetaResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface SpawnMetaOpts {
  root: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
}

/**
 * Spawn: node bin/homer-meta.js <cmd...> --root <root>
 * Flags after subcommand (Commander / Meta-C style).
 */
export async function spawnMeta(
  args: string[],
  opts: SpawnMetaOpts,
): Promise<SpawnMetaResult> {
  if (!existsSync(META_BIN)) {
    throw new Error(`homer-meta bin missing; run npm run build`);
  }
  const cwd = opts.cwd ?? opts.root;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  // Insert --root after first arg if first is a command
  const fullArgs = [META_BIN, ...args, "--root", opts.root];
  const env = opts.env ? { ...process.env, ...opts.env } : { ...process.env };

  return new Promise((resolve, reject) => {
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
      child.kill("SIGTERM");
      finish(() =>
        reject(new Error(`spawnMeta timeout ${timeoutMs}ms: ${args.join(" ")}`)),
      );
    }, timeoutMs);
    child.stdout?.on("data", (d) => (stdout += String(d)));
    child.stderr?.on("data", (d) => (stderr += String(d)));
    child.on("error", (e) => finish(() => reject(e)));
    child.on("close", (code) =>
      finish(() =>
        resolve({ exitCode: code ?? 1, stdout, stderr }),
      ),
    );
  });
}

export function parseMetaJson(stdout: string): Record<string, unknown> {
  const line = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .at(-1);
  if (!line) throw new Error(`no JSON line in stdout: ${stdout}`);
  return JSON.parse(line) as Record<string, unknown>;
}
