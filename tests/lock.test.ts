import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { withClaimsLock } from "../src/lock.js";

describe("withClaimsLock", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-lock-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("serializes concurrent critical sections (shared counter)", async () => {
    let counter = 0;
    const observed: number[] = [];

    const run = async (holdMs: number) => {
      await withClaimsLock(root, async () => {
        const start = counter;
        // yield so a racer would interleave without the lock
        await new Promise((r) => setTimeout(r, holdMs));
        counter = start + 1;
        observed.push(counter);
      });
    };

    await Promise.all([run(40), run(40), run(40)]);

    expect(counter).toBe(3);
    expect(observed).toEqual([1, 2, 3]);
  });

  it("releases lock so a second call can enter", async () => {
    const order: string[] = [];
    await withClaimsLock(root, async () => {
      order.push("a");
    });
    await withClaimsLock(root, async () => {
      order.push("b");
    });
    expect(order).toEqual(["a", "b"]);
  });
});
