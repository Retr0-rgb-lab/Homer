import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, beforeAll } from "vitest";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../..");
const BIN = join(REPO, "bin", "homer-meta.js");

function spawnMeta(
  args: string[],
  cwd: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [BIN, ...args], {
      cwd,
      env: { ...process.env },
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (code) =>
      resolve({ code: code ?? 1, stdout, stderr }),
    );
  });
}

function tempProject(): string {
  const root = mkdtempSync(join(tmpdir(), "meta-cli-"));
  mkdirSync(join(root, ".homer", "contracts", "v001"), { recursive: true });
  writeFileSync(
    join(root, ".homer", "contracts", "current.json"),
    JSON.stringify({
      version: "v001",
      frozen_at: "2026-08-05T00:00:00.000Z",
      approved_by: "human",
    }),
  );
  return root;
}

describe("homer-meta process CLI", () => {
  beforeAll(() => {
    expect(existsSync(BIN)).toBe(true);
    expect(existsSync(join(REPO, "dist", "meta", "cli.js"))).toBe(true);
  });

  it("version exits 0", async () => {
    const r = await spawnMeta(["version", "--json"], REPO);
    expect(r.code).toBe(0);
    const j = JSON.parse(r.stdout);
    expect(j.ok).toBe(true);
    expect(j.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it(
    "init + prepare + status + validate",
    { timeout: 20_000 },
    async () => {
      const root = tempProject();
      let r = await spawnMeta(["init", "--root", root, "--json"], REPO);
      expect(r.code).toBe(0);
      expect(existsSync(join(root, ".homer-meta", "config.json"))).toBe(true);

      r = await spawnMeta(
        ["prepare", "--root", root, "--id", "b1", "--json"],
        REPO,
      );
      expect(r.code).toBe(0);
      const prep = JSON.parse(r.stdout);
      expect(prep.brief_id).toBe("b1");
      expect(prep.brief_hash).toMatch(/^[a-f0-9]{64}$/);

      r = await spawnMeta(
        [
          "wave",
          "open",
          "--root",
          root,
          "--id",
          "w001",
          "--brief-id",
          "b1",
          "--json",
        ],
        REPO,
      );
      expect(r.code).toBe(0);

      r = await spawnMeta(["status", "--root", root, "--json"], REPO);
      expect(r.code).toBe(0);
      const st = JSON.parse(r.stdout);
      expect(st.open_waves).toContain("w001");

      r = await spawnMeta(["validate", "--root", root, "--json"], REPO);
      expect(r.code).toBe(0);
    },
  );

  it(
    "wave open without freeze fails HOMER_UNFROZEN",
    { timeout: 15_000 },
    async () => {
      const root = mkdtempSync(join(tmpdir(), "meta-nofreeze-"));
      await spawnMeta(["init", "--root", root], REPO);
      await spawnMeta(["prepare", "--root", root, "--id", "b1"], REPO);
      const r = await spawnMeta(
        [
          "wave",
          "open",
          "--root",
          root,
          "--id",
          "w001",
          "--brief-id",
          "b1",
          "--json",
        ],
        REPO,
      );
      expect(r.code).not.toBe(0);
      const j = JSON.parse(r.stdout);
      expect(j.ok).toBe(false);
      expect(j.code).toBe("HOMER_UNFROZEN");
    },
  );

  it("not initialized status fails NOT_INITIALIZED", async () => {
    const root = mkdtempSync(join(tmpdir(), "meta-empty-"));
    const r = await spawnMeta(["status", "--root", root, "--json"], REPO);
    expect(r.code).toBe(3);
    const j = JSON.parse(r.stdout);
    expect(j.code).toBe("NOT_INITIALIZED");
  });
});
