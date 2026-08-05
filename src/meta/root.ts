import { existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { MetaError } from "./errors.js";

function hasDir(base: string, name: string): boolean {
  const p = join(base, name);
  try {
    return existsSync(p) && statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Walk upward collecting `.homer/` and `.homer-meta/` markers.
 * ROOT_MISMATCH if markers live at different directory levels.
 * Returns nearest directory that has `.homer-meta` if present, else nearest with `.homer`.
 */
export function findMetaRepoRoot(startDir: string): string | null {
  let dir = resolve(startDir);
  let foundHomer: string | null = null;
  let foundMeta: string | null = null;

  for (;;) {
    if (hasDir(dir, ".homer")) foundHomer = foundHomer ?? dir;
    if (hasDir(dir, ".homer-meta")) foundMeta = foundMeta ?? dir;

    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  if (foundHomer && foundMeta && foundHomer !== foundMeta) {
    throw new MetaError(
      "ROOT_MISMATCH",
      `.homer at ${foundHomer} vs .homer-meta at ${foundMeta}`,
    );
  }

  return foundMeta ?? foundHomer ?? null;
}

export function requireMetaRoot(startDir: string): string {
  const root = findMetaRepoRoot(startDir);
  if (!root || !hasDir(root, ".homer-meta")) {
    throw new MetaError(
      "NOT_INITIALIZED",
      "no .homer-meta/ found (run homer-meta init)",
    );
  }
  return root;
}
