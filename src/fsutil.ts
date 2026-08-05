import { randomBytes } from "node:crypto";
import { mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/**
 * Atomically write text: write to a temp file in the same directory, then rename.
 * Creates parent directories as needed.
 */
export async function atomicWriteText(
  path: string,
  text: string,
): Promise<void> {
  const dir = dirname(path);
  await mkdir(dir, { recursive: true });
  const tmp = join(
    dir,
    `.homer-tmp-${process.pid}-${randomBytes(8).toString("hex")}`,
  );
  try {
    await writeFile(tmp, text, "utf8");
    await rename(tmp, path);
  } catch (err) {
    try {
      await unlink(tmp);
    } catch {
      /* ignore cleanup errors */
    }
    throw err;
  }
}

/**
 * Atomically write JSON (pretty-printed with trailing newline).
 */
export async function atomicWriteJson(
  path: string,
  data: unknown,
): Promise<void> {
  const text = `${JSON.stringify(data, null, 2)}\n`;
  await atomicWriteText(path, text);
}
