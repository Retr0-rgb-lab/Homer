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
 * Walk upward for a repo root containing `.homer-meta/` and/or `.homer/`.
 * Prefer a directory that has either marker. Detect ROOT_MISMATCH if both
 * markers appear at different levels of the walk.
 */
export function findMetaRepoRoot(startDir: string): string | null {
  let dir = resolve(startDir);
  let foundHomer: string | null = null;
  let foundMeta: string | null = null;

  for (;;) {
    const hasHomer = hasDir(dir, ".homer");
    const hasMeta = hasDir(dir, ".homer-meta");

    if (hasHomer) foundHomer = foundHomer ?? dir;
    if (hasMeta) foundMeta = foundMeta ?? dir;

    if (hasHomer || hasMeta) {
      if (foundHomer && foundMeta && foundHomer !== foundMeta) {
        throw new MetaError(
          "ROOT_MISMATCH",
          `.homer at ${foundHomer} vs .homer-meta at ${foundMeta}`,
        );
      }
      return dir;
    }

    const parent = dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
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
