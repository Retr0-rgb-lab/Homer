import { existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/**
 * Walk upward from `startDir` and return the first directory that contains
 * a `.homer/` directory. Returns null if none is found before the filesystem root.
 * Spec 01: repo root is the parent of `.homer/`.
 */
export function findRepoRoot(startDir: string): string | null {
  let dir = resolve(startDir);

  for (;;) {
    const homer = join(dir, ".homer");
    try {
      if (existsSync(homer) && statSync(homer).isDirectory()) {
        return dir;
      }
    } catch {
      /* permission / race — keep walking */
    }

    const parent = dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}
