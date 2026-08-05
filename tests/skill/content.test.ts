/**
 * Skill content & init install integrity (no LLM).
 * Spec: docs/specs/stress/08-skill-content.md v1.0
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createHash } from "node:crypto";
import { mkdtemp, rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { initProject, resolveTemplatesDir } from "../../src/init.js";

function normalizeNewlines(s: string): string {
  return s.replace(/\r\n/g, "\n");
}

function contentHash(s: string): string {
  return createHash("sha256")
    .update(normalizeNewlines(s), "utf8")
    .digest("hex");
}

function readTemplate(skill: "homer-orchestrate" | "homer-implementer"): string {
  const t = resolveTemplatesDir();
  return readFileSync(join(t, "skills", skill, "SKILL.md"), "utf8");
}

/** Case-insensitive substring check. */
function has(text: string, needle: string): boolean {
  return text.toLowerCase().includes(needle.toLowerCase());
}

/** Require pattern A and at least one of patterns B. */
function hasPair(
  text: string,
  a: string | RegExp,
  bAlts: Array<string | RegExp>,
): boolean {
  const hasA =
    typeof a === "string" ? has(text, a) : a.test(text);
  if (!hasA) return false;
  return bAlts.some((b) =>
    typeof b === "string" ? has(text, b) : b.test(text),
  );
}

describe("skill content (08-skill-content)", () => {
  describe("2.1 orchestrate template substrings", () => {
    const orch = () => readTemplate("homer-orchestrate");

    it("is non-empty UTF-8 with a Markdown heading", () => {
      const text = orch();
      expect(text.length).toBeGreaterThan(0);
      expect(text).toMatch(/^#+\s/m);
    });

    it("frontmatter name contains homer when present", () => {
      const text = orch();
      if (text.startsWith("---")) {
        const end = text.indexOf("---", 3);
        const fm = end >= 0 ? text.slice(0, end) : text.slice(0, 200);
        expect(fm.toLowerCase()).toMatch(/name:\s*.*homer/);
      }
    });

    it("mentions freeze (homer freeze or freeze)", () => {
      const t = orch();
      expect(has(t, "homer freeze") || has(t, "freeze")).toBe(true);
    });

    it("mentions claim (homer claim or claim)", () => {
      const t = orch();
      expect(has(t, "homer claim") || has(t, "claim")).toBe(true);
    });

    it("mentions gate (homer gate or gate)", () => {
      const t = orch();
      expect(has(t, "homer gate") || has(t, "gate")).toBe(true);
    });

    it("human L0 approval language (L0 + human|批准|approv)", () => {
      const t = orch();
      expect(
        hasPair(t, "L0", ["human", "批准", "approv"]),
      ).toBe(true);
    });

    it("forbids peer renegotiation (peer + not|禁止|never|do not)", () => {
      const t = orch();
      expect(
        hasPair(t, "peer", [
          /\bnot\b/i,
          "禁止",
          "never",
          "do not",
          "don't",
        ]),
      ).toBe(true);
    });

    it("full vs sequential / skills-only / parallel", () => {
      const t = orch();
      expect(has(t, "full")).toBe(true);
      expect(
        has(t, "parallel") || has(t, "skills-only") || has(t, "sequential"),
      ).toBe(true);
    });
  });

  describe("2.2 implementer template substrings", () => {
    const imp = () => readTemplate("homer-implementer");

    it("is non-empty UTF-8 with a Markdown heading", () => {
      const text = imp();
      expect(text.length).toBeGreaterThan(0);
      expect(text).toMatch(/^#+\s/m);
    });

    it("frontmatter name contains homer when present", () => {
      const text = imp();
      if (text.startsWith("---")) {
        const end = text.indexOf("---", 3);
        const fm = end >= 0 ? text.slice(0, end) : text.slice(0, 200);
        expect(fm.toLowerCase()).toMatch(/name:\s*.*homer/);
      }
    });

    it("mentions cold-start", () => {
      const t = imp();
      expect(has(t, "cold-start") || has(t, "cold start")).toBe(true);
    });

    it("mentions return.json", () => {
      expect(has(imp(), "return.json")).toBe(true);
    });

    it("mentions open_questions", () => {
      expect(has(imp(), "open_questions")).toBe(true);
    });

    it("does not modify contracts (contract + not|禁止|never|do not)", () => {
      const t = imp();
      expect(
        hasPair(t, "contract", [
          /\bnot\b/i,
          "禁止",
          "never",
          "do not",
          "don't",
          "Did not",
        ]),
      ).toBe(true);
    });

    it("lease boundary (allowed|lease|paths)", () => {
      const t = imp();
      expect(
        has(t, "allowed") || has(t, "lease") || has(t, "paths"),
      ).toBe(true);
    });
  });

  describe("3. init fidelity", () => {
    let root: string;

    beforeEach(async () => {
      root = await mkdtemp(join(tmpdir(), "homer-skill-content-"));
    });

    afterEach(async () => {
      await rm(root, { recursive: true, force: true });
    });

    it("3.1 init --hosts grok,kimi installs skills equal to templates (hash)", () => {
      initProject({ root, hosts: ["grok", "kimi"] });

      const orchTpl = contentHash(readTemplate("homer-orchestrate"));
      const impTpl = contentHash(readTemplate("homer-implementer"));

      const paths = [
        ".agents/skills/homer-orchestrate/SKILL.md",
        ".agents/skills/homer-implementer/SKILL.md",
        ".kimi/skills/homer-orchestrate/SKILL.md",
        ".kimi/skills/homer-implementer/SKILL.md",
      ];

      for (const rel of paths) {
        expect(existsSync(join(root, rel)), rel).toBe(true);
        const installed = readFileSync(join(root, rel), "utf8");
        const h = contentHash(installed);
        if (rel.includes("orchestrate")) {
          expect(h, rel).toBe(orchTpl);
        } else {
          expect(h, rel).toBe(impTpl);
        }
      }
    });

    it("3.2 re-init without force keeps frozen contracts and custom skills", async () => {
      initProject({ root, hosts: ["grok", "kimi"] });

      const v001 = join(root, ".homer", "contracts", "v001");
      await mkdir(v001, { recursive: true });
      await writeFile(join(v001, "L0.md"), "## frozen-v001\n", "utf8");
      await writeFile(
        join(v001, "L1.json"),
        JSON.stringify({ schema_version: 1, version: "v001", title: "keep" }),
        "utf8",
      );
      await writeFile(
        join(root, ".homer", "contracts", "current.json"),
        JSON.stringify({
          version: "v001",
          frozen_at: "2026-08-05T00:00:00.000Z",
          approved_by: "human",
        }),
        "utf8",
      );

      const skillPath = join(
        root,
        ".agents",
        "skills",
        "homer-orchestrate",
        "SKILL.md",
      );
      await writeFile(skillPath, "# user-modified skill\n", "utf8");

      const result = initProject({
        root,
        hosts: ["grok", "kimi"],
        force: false,
      });

      expect(await readFile(join(v001, "L0.md"), "utf8")).toBe(
        "## frozen-v001\n",
      );
      expect(existsSync(join(root, ".homer", "contracts", "current.json"))).toBe(
        true,
      );
      expect(await readFile(skillPath, "utf8")).toBe("# user-modified skill\n");
      expect(result.created).not.toContain(
        ".agents/skills/homer-orchestrate/SKILL.md",
      );
    });

    it("3.3 --force restores skills to template; frozen dirs remain", async () => {
      initProject({ root, hosts: ["grok"] });
      const v001 = join(root, ".homer", "contracts", "v001");
      await mkdir(v001, { recursive: true });
      await writeFile(join(v001, "marker.txt"), "keep-me", "utf8");

      const skillPath = join(
        root,
        ".agents",
        "skills",
        "homer-orchestrate",
        "SKILL.md",
      );
      await writeFile(skillPath, "# dirtied\n", "utf8");

      initProject({ root, hosts: ["grok"], force: true });

      expect(await readFile(join(v001, "marker.txt"), "utf8")).toBe("keep-me");
      const restored = await readFile(skillPath, "utf8");
      expect(contentHash(restored)).toBe(
        contentHash(readTemplate("homer-orchestrate")),
      );
    });
  });
});
