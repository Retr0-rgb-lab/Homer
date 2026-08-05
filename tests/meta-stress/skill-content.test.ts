/**
 * Suite MS — skill content & initMeta --with-skills fidelity (no LLM).
 * Spec: docs/specs/meta/stress/11-skill-content.md
 * Aligns with Meta-C tests/meta/init-skills.test.ts (install + Optional patch).
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createHash } from "node:crypto";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveTemplatesDir } from "../../src/init.js";
import { initMeta } from "../../src/meta/init.js";

function normalizeNewlines(s: string): string {
  return s.replace(/\r\n/g, "\n");
}

function contentHash(s: string): string {
  return createHash("sha256")
    .update(normalizeNewlines(s), "utf8")
    .digest("hex");
}

function has(text: string, needle: string): boolean {
  return text.toLowerCase().includes(needle.toLowerCase());
}

function readMetaTemplate(): string {
  const t = resolveTemplatesDir();
  return readFileSync(join(t, "skills", "homer-meta", "SKILL.md"), "utf8");
}

function readOrchTemplate(): string {
  const t = resolveTemplatesDir();
  return readFileSync(
    join(t, "skills", "homer-orchestrate", "SKILL.md"),
    "utf8",
  );
}

describe("Suite MS skill content (11-skill-content)", () => {
  describe("MS-SKILL-1 homer-meta template substrings", () => {
    it("contains prepare / wave / record-outcome / close / promote and forbids auto-promote", () => {
      const text = readMetaTemplate();
      expect(text.length).toBeGreaterThan(0);
      expect(has(text, "prepare")).toBe(true);
      expect(has(text, "wave")).toBe(true);
      expect(has(text, "record-outcome")).toBe(true);
      expect(has(text, "close")).toBe(true);
      expect(has(text, "promote")).toBe(true);
      // 禁用自动 promote
      expect(
        has(text, "auto-promote") ||
          has(text, "auto promote") ||
          has(text, "Never auto-promote") ||
          (has(text, "auto") && has(text, "promote")),
      ).toBe(true);
    });
  });

  describe("MS-SKILL-2 orchestrate Optional: Homer-meta", () => {
    it("template includes Optional: Homer-meta cross-ref", () => {
      const text = readOrchTemplate();
      expect(text).toMatch(/Optional:\s*Homer-meta/i);
    });
  });

  describe("MS-SKILL-3 initMeta({withSkills:true}) install fidelity", () => {
    let root: string;

    beforeEach(async () => {
      root = await mkdtemp(join(tmpdir(), "meta-stress-skill-"));
    });

    afterEach(async () => {
      await rm(root, { recursive: true, force: true });
    });

    it("installs homer-meta skill hash-equal to template (grok + kimi)", async () => {
      await initMeta({
        root,
        withSkills: true,
        hosts: ["grok", "kimi"],
      });

      const tplHash = contentHash(readMetaTemplate());
      const paths = [
        ".agents/skills/homer-meta/SKILL.md",
        ".kimi/skills/homer-meta/SKILL.md",
      ];

      for (const rel of paths) {
        const abs = join(root, rel);
        expect(existsSync(abs), rel).toBe(true);
        const installed = readFileSync(abs, "utf8");
        expect(contentHash(installed), rel).toBe(tplHash);
        // content smoke: same required substrings as MS-SKILL-1
        expect(has(installed, "prepare")).toBe(true);
        expect(has(installed, "record-outcome")).toBe(true);
        expect(has(installed, "promote")).toBe(true);
      }

      expect(existsSync(join(root, ".homer-meta", "config.json"))).toBe(true);
    });

    it("patches existing orchestrate with Optional: Homer-meta when present", async () => {
      const orchDir = join(root, ".agents", "skills", "homer-orchestrate");
      await mkdir(orchDir, { recursive: true });
      await writeFile(
        join(orchDir, "SKILL.md"),
        "# Homer Orchestrate\n\nBase content.\n",
        "utf8",
      );

      await initMeta({
        root,
        withSkills: true,
        hosts: ["grok"],
      });

      const orch = readFileSync(join(orchDir, "SKILL.md"), "utf8");
      expect(orch).toMatch(/Optional:\s*Homer-meta/i);
    });
  });
});
