/**
 * Chaos board / FS stress tests.
 * Spec: docs/specs/stress/05-chaos.md v1.1
 */
import { describe, it, expect } from "vitest";
import { mkdtemp, rm, writeFile, unlink, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { listActiveClaims, claimsDir } from "../../src/board.js";
import { createClaim } from "../../src/claim.js";
import { gateClaim } from "../../src/gate.js";
import { HomerError } from "../../src/errors.js";
import { validateAll } from "../../src/validate.js";
import {
  writeDraft,
  freezeCli,
  claimCli,
  writeReturn,
  goodReturn,
} from "../helpers/board.js";
import { spawnHomer, parseJsonLine } from "../helpers/spawn-homer.js";

async function setupRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "homer-chaos-"));
  await writeDraft(root);
  await freezeCli(root);
  return root;
}

describe("chaos board (S-CHAOS-1..5)", () => {
  it("S-CHAOS-1: truncated claim JSON — no crash; invalid not active", async () => {
    const root = await setupRoot();
    try {
      expect(
        await claimCli(root, { paths: "src/**", owner: "a", id: "good" }),
      ).toBe(0);
      expect(listActiveClaims(root).map((c) => c.id)).toContain("good");

      // Truncate a second claim file to illegal JSON
      const brokenPath = join(claimsDir(root), "broken.json");
      await writeFile(brokenPath, '{ "id":', "utf8");

      // Domain: listActive skips corrupt; good remains active
      const active = listActiveClaims(root);
      expect(active.every((c) => c.id !== "broken")).toBe(true);
      expect(active.some((c) => c.id === "good")).toBe(true);

      // New claim on non-overlapping path must not crash on corrupt neighbor
      const c2 = await createClaim({
        root,
        paths: ["tests/**"],
        owner: "b",
        id: "other",
      });
      expect(c2.status).toBe("active");

      // validate reports problem on corrupt claim
      const v = validateAll(root);
      expect(v.ok).toBe(false);
      if (!v.ok) {
        expect(v.errors.some((e) => /broken|claim|JSON|Unexpected/i.test(e))).toBe(
          true,
        );
      }

      // spawn status completes without uncaughtException
      const st = await spawnHomer(["status"], { root });
      expect(st.exitCode).toBe(0);
      expect(st.stdout).toMatch(/good|other/i);

      // spawn claim another path — process must complete (exit may fail PATH_NOT_ALLOWED)
      const r = await spawnHomer(
        [
          "--json",
          "claim",
          "--paths",
          "docs/**",
          "--owner",
          "c",
          "--id",
          "c3",
        ],
        { root },
      );
      expect(typeof r.exitCode).toBe("number");

      // validate via CLI fails (SCHEMA_INVALID) rather than hang/crash
      const val = await spawnHomer(["--json", "validate"], { root });
      expect(val.exitCode).not.toBe(0);
      const j = parseJsonLine(val.stdout);
      expect(j?.ok).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("S-CHAOS-2: delete current.json → claim exit 4 UNFROZEN", async () => {
    const root = await setupRoot();
    try {
      await unlink(join(root, ".homer", "contracts", "current.json"));
      expect(existsSync(join(root, ".homer", "contracts", "current.json"))).toBe(
        false,
      );

      // Domain API
      await expect(
        createClaim({ root, paths: ["src/**"], owner: "a", id: "x" }),
      ).rejects.toMatchObject({ code: "UNFROZEN", exitCode: 4 });

      // CLI spawn
      const r = await spawnHomer(
        [
          "--json",
          "claim",
          "--paths",
          "src/**",
          "--owner",
          "a",
          "--id",
          "x",
        ],
        { root },
      );
      expect(r.exitCode).toBe(4);
      const j = parseJsonLine(r.stdout);
      expect(j).toMatchObject({ ok: false, code: "UNFROZEN" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("S-CHAOS-3: claim file deleted before gate → CLAIM_NOT_FOUND", async () => {
    const root = await setupRoot();
    try {
      expect(
        await claimCli(root, { paths: "src/**", owner: "a", id: "gone" }),
      ).toBe(0);
      await writeReturn(root, "gone", goodReturn("gone"));

      // Delete claim file after return is written
      await unlink(join(claimsDir(root), "gone.json"));

      await expect(gateClaim({ root, claimId: "gone" })).rejects.toMatchObject({
        code: "CLAIM_NOT_FOUND",
        exitCode: 1,
      });

      const r = await spawnHomer(["--json", "gate", "--claim", "gone"], {
        root,
      });
      expect(r.exitCode).toBe(1);
      const j = parseJsonLine(r.stdout);
      expect(j).toMatchObject({ ok: false, code: "CLAIM_NOT_FOUND" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("S-CHAOS-4: junk .tmp / .homer-tmp-* ignored by status/listActive", async () => {
    const root = await setupRoot();
    try {
      expect(
        await claimCli(root, { paths: "src/**", owner: "a", id: "real" }),
      ).toBe(0);

      const dir = claimsDir(root);
      await writeFile(
        join(dir, "foo.json.tmp"),
        JSON.stringify({
          id: "foo",
          status: "active",
          contract_version: "v001",
          schema_version: 1,
          allowed_paths: ["tests/**"],
          forbidden_paths: [],
          owner: "junk",
          created_at: "2026-08-05T00:00:00.000Z",
          updated_at: "2026-08-05T00:00:00.000Z",
        }),
        "utf8",
      );
      await writeFile(join(dir, ".homer-tmp-junk"), "not-json-garbage", "utf8");
      await writeFile(join(dir, "orphan-no-ext"), "garbage", "utf8");

      const active = listActiveClaims(root);
      expect(active.map((c) => c.id)).toEqual(["real"]);
      expect(active.some((c) => c.id === "foo")).toBe(false);

      const names = await readdir(dir);
      expect(names).toContain("foo.json.tmp");
      expect(names).toContain(".homer-tmp-junk");

      // status does not crash; active list excludes foo
      const st = await spawnHomer(["--json", "status"], { root });
      expect(st.exitCode).toBe(0);
      const j = parseJsonLine(st.stdout);
      const claims = (j?.active_claims as Array<{ id: string }>) ?? [];
      expect(claims.map((c) => c.id)).toEqual(["real"]);

      // validate ignores non-*.json tmp (spec: 可不报 tmp)
      const v = validateAll(root);
      expect(v.ok).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("S-CHAOS-5: missing evidence dir → EVIDENCE_MISSING", async () => {
    const root = await setupRoot();
    try {
      expect(
        await claimCli(root, { paths: "src/**", owner: "a", id: "noev" }),
      ).toBe(0);
      // Do not create evidence/noev/

      await expect(gateClaim({ root, claimId: "noev" })).rejects.toBeInstanceOf(
        HomerError,
      );
      await expect(gateClaim({ root, claimId: "noev" })).rejects.toMatchObject({
        code: "EVIDENCE_MISSING",
        exitCode: 1,
      });

      const r = await spawnHomer(["--json", "gate", "--claim", "noev"], {
        root,
      });
      expect(r.exitCode).toBe(1);
      const j = parseJsonLine(r.stdout);
      expect(j).toMatchObject({ ok: false, code: "EVIDENCE_MISSING" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
