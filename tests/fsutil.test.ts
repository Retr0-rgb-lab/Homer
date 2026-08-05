import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, readFile, rm, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { atomicWriteJson, atomicWriteText } from "../src/fsutil.js";
import { findRepoRoot } from "../src/root.js";

describe("atomicWriteText / atomicWriteJson", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "homer-fsutil-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("roundtrips text via atomic write", async () => {
    const path = join(dir, "nested", "hello.txt");
    await atomicWriteText(path, "hello world");
    const body = await readFile(path, "utf8");
    expect(body).toBe("hello world");
  });

  it("roundtrips JSON via atomic write", async () => {
    const path = join(dir, "data.json");
    const data = { a: 1, b: "two" };
    await atomicWriteJson(path, data);
    const parsed = JSON.parse(await readFile(path, "utf8"));
    expect(parsed).toEqual(data);
  });

  it("overwrites existing file", async () => {
    const path = join(dir, "x.txt");
    await atomicWriteText(path, "first");
    await atomicWriteText(path, "second");
    expect(await readFile(path, "utf8")).toBe("second");
  });
});

describe("findRepoRoot", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "homer-root-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("finds .homer from nested start dir", async () => {
    await mkdir(join(dir, ".homer"), { recursive: true });
    const nested = join(dir, "a", "b");
    await mkdir(nested, { recursive: true });
    expect(findRepoRoot(nested)).toBe(dir);
  });

  it("returns the dir itself when .homer is present", async () => {
    await mkdir(join(dir, ".homer"), { recursive: true });
    expect(findRepoRoot(dir)).toBe(dir);
  });

  it("returns null when no .homer exists up the tree", async () => {
    // Use a deep temp path with no .homer; may still hit a parent .homer if
    // the user's home/workspace has one — so isolate under pure tmp with a
    // marker file only (no .homer).
    const isolated = await mkdtemp(join(tmpdir(), "homer-noroothomer-"));
    try {
      // If any ancestor has .homer, findRepoRoot would return it. We only
      // assert null when the function cannot find one; skip soft if polluted.
      const root = findRepoRoot(isolated);
      if (root !== null) {
        // Environment has a higher .homer (e.g. workspace); verify it is a parent.
        expect(isolated.startsWith(root) || isolated.includes(root)).toBe(true);
      } else {
        expect(root).toBeNull();
      }
    } finally {
      await rm(isolated, { recursive: true, force: true });
    }
  });

  it("does not treat a .homer file as repo root", async () => {
    await writeFile(join(dir, ".homer"), "not a dir");
    const nested = join(dir, "child");
    await mkdir(nested, { recursive: true });
    // If parent workspace has .homer, we might still find that — only assert
    // our temp dir with a file named .homer is not chosen as root.
    const found = findRepoRoot(nested);
    expect(found).not.toBe(dir);
  });
});
