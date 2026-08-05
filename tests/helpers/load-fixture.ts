/**
 * Load a disk board fixture into a temp directory.
 * Spec: docs/specs/stress/02-fixtures.md
 *
 * Note: uses manual recursive copy — Node `cpSync` can hard-abort on some
 * Windows + non-ASCII path setups without throwing a catchable error.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURES_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
  "boards",
);

export interface FixtureManifest {
  id: string;
  description: string;
  expect?: {
    second_claim_paths?: string[];
    exit_code?: number;
    error_code?: string;
    [key: string]: unknown;
  };
}

export function fixturesRoot(): string {
  return FIXTURES_ROOT;
}

function copyDirRecursive(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src)) {
    const from = join(src, name);
    const to = join(dest, name);
    const st = statSync(from);
    if (st.isDirectory()) {
      copyDirRecursive(from, to);
    } else if (st.isFile()) {
      copyFileSync(from, to);
    }
  }
}

/**
 * Copy `tests/fixtures/boards/<id>/` contents into a fresh temp dir.
 * Does not modify the source tree. Call `cleanup()` when done.
 */
export function loadBoardFixture(id: string): {
  root: string;
  manifest: FixtureManifest;
  cleanup: () => void;
} {
  const src = join(FIXTURES_ROOT, id);
  if (!existsSync(src)) {
    throw new Error(
      `unknown board fixture: ${id} (expected under ${FIXTURES_ROOT})`,
    );
  }

  const root = mkdtempSync(join(tmpdir(), `homer-fixture-${id}-`));
  copyDirRecursive(src, root);

  let manifest: FixtureManifest = { id, description: "" };
  const manifestPath = join(root, "manifest.json");
  if (existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(
        readFileSync(manifestPath, "utf8"),
      ) as FixtureManifest;
    } catch {
      manifest = { id, description: "(invalid manifest.json)" };
    }
  }

  const cleanup = (): void => {
    try {
      rmSync(root, { recursive: true, force: true });
    } catch {
      /* best-effort on Windows locks */
    }
  };

  return { root, manifest, cleanup };
}
