import { open, unlink, mkdir } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { join } from "node:path";

const LOCK_TIMEOUT_MS = 5000;
const BACKOFF_MIN_MS = 10;
const BACKOFF_JITTER_MS = 20;

/**
 * Hold a per-root exclusive lock around claims create critical section.
 * Lock path: `.homer/claims/.lock` via O_EXCL (wx).
 *
 * Spec: 03-claim-lease §3.1 steps 8–9 (v1.2).
 */
export async function withClaimsLock<T>(
  root: string,
  fn: () => T | Promise<T>,
): Promise<T> {
  const dir = join(root, ".homer", "claims");
  await mkdir(dir, { recursive: true });
  const lockPath = join(dir, ".lock");
  const start = Date.now();
  let handle: FileHandle | undefined;

  while (Date.now() - start < LOCK_TIMEOUT_MS) {
    try {
      handle = await open(lockPath, "wx");
      break;
    } catch {
      await new Promise((r) =>
        setTimeout(r, BACKOFF_MIN_MS + Math.random() * BACKOFF_JITTER_MS),
      );
    }
  }

  if (!handle) {
    throw new Error("claims lock timeout");
  }

  try {
    return await fn();
  } finally {
    await handle.close();
    try {
      await unlink(lockPath);
    } catch {
      /* ignore missing/raced unlock */
    }
  }
}
