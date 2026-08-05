import { resolve } from "node:path";
import { existsSync, statSync } from "node:fs";
import { HomerError } from "../errors.js";
import { findRepoRoot } from "../root.js";

export interface CliIo {
  log: (line: string) => void;
  error: (line: string) => void;
}

export interface GlobalOpts {
  root?: string;
  json?: boolean;
  cwd: string;
  io: CliIo;
}

export function defaultIo(): CliIo {
  return {
    log: (line) => console.log(line),
    error: (line) => console.error(line),
  };
}

/**
 * Resolve repo root for commands that require an initialized board.
 * --root wins; otherwise walk up from cwd for `.homer/`.
 */
export function requireRepoRoot(g: GlobalOpts): string {
  if (g.root) {
    const root = resolve(g.cwd, g.root);
    const homer = resolve(root, ".homer");
    if (!existsSync(homer) || !statSync(homer).isDirectory()) {
      throw new HomerError(
        "NOT_INITIALIZED",
        `no .homer/ under --root ${root}`,
        { root },
      );
    }
    return root;
  }
  const found = findRepoRoot(g.cwd);
  if (!found) {
    throw new HomerError(
      "NOT_INITIALIZED",
      `no Homer repo found from ${g.cwd} (run homer init)`,
      { cwd: g.cwd },
    );
  }
  return found;
}

/**
 * Root for init: --root or cwd (does not require existing .homer).
 */
export function resolveInitRoot(g: GlobalOpts): string {
  if (g.root) return resolve(g.cwd, g.root);
  return resolve(g.cwd);
}

export function emitOk(
  g: GlobalOpts,
  human: string,
  payload: Record<string, unknown> = {},
): void {
  if (g.json) {
    g.io.log(JSON.stringify({ ok: true, ...payload }));
  } else {
    g.io.log(human);
  }
}

export function emitFail(
  g: GlobalOpts,
  human: string,
  code: string,
  details?: unknown,
): void {
  if (g.json) {
    const body: Record<string, unknown> = { ok: false, code };
    if (details !== undefined) body.details = details;
    g.io.log(JSON.stringify(body));
  } else {
    g.io.error(human);
  }
}
