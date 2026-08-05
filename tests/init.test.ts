import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { initProject, resolveTemplatesDir } from "../src/init.js";
import { parseL0 } from "../src/l0.js";
import { validateL1 } from "../src/schema.js";

describe("initProject", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "homer-init-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("resolveTemplatesDir finds package templates", () => {
    const dir = resolveTemplatesDir();
    expect(existsSync(join(dir, "draft", "L0.md"))).toBe(true);
    expect(
      existsSync(join(dir, "skills", "homer-orchestrate", "SKILL.md")),
    ).toBe(true);
    expect(
      existsSync(join(dir, "skills", "homer-implementer", "SKILL.md")),
    ).toBe(true);
  });

  it("creates .homer layout, draft templates, and grok+kimi skills", () => {
    const result = initProject({
      root,
      hosts: ["grok", "kimi"],
    });

    const mustExist = [
      ".homer/README.md",
      ".homer/config.json",
      ".homer/contracts/_draft/L0.md",
      ".homer/contracts/_draft/L1.json",
      ".homer/claims",
      ".homer/packets",
      ".homer/evidence",
      ".agents/skills/homer-orchestrate/SKILL.md",
      ".agents/skills/homer-implementer/SKILL.md",
      ".kimi/skills/homer-orchestrate/SKILL.md",
      ".kimi/skills/homer-implementer/SKILL.md",
    ];

    for (const rel of mustExist) {
      expect(existsSync(join(root, rel)), rel).toBe(true);
    }

    expect(result.created.length).toBeGreaterThan(0);
    expect(result.created).toEqual(
      expect.arrayContaining([
        ".homer/README.md",
        ".homer/config.json",
        ".homer/contracts/_draft/L0.md",
        ".agents/skills/homer-orchestrate/SKILL.md",
        ".kimi/skills/homer-orchestrate/SKILL.md",
      ]),
    );

    const config = JSON.parse(
      readFileSync(join(root, ".homer/config.json"), "utf8"),
    );
    expect(config).toMatchObject({
      schema_version: 1,
      hosts: ["grok", "kimi"],
      default_host: "grok",
      path_match: "glob",
    });
  });

  it("default hosts are agents only (no .kimi)", () => {
    initProject({ root });
    expect(
      existsSync(join(root, ".agents/skills/homer-orchestrate/SKILL.md")),
    ).toBe(true);
    expect(
      existsSync(join(root, ".agents/skills/homer-implementer/SKILL.md")),
    ).toBe(true);
    expect(existsSync(join(root, ".kimi/skills"))).toBe(false);
    const config = JSON.parse(
      readFileSync(join(root, ".homer/config.json"), "utf8"),
    );
    expect(config.hosts).toEqual(["agents"]);
    expect(config.default_host).toBe("agents");
  });

  it("agents host installs under .agents/skills", () => {
    initProject({ root, hosts: ["agents"] });
    expect(
      existsSync(join(root, ".agents/skills/homer-orchestrate/SKILL.md")),
    ).toBe(true);
    expect(existsSync(join(root, ".kimi/skills"))).toBe(false);
  });

  it("draft L0 has six required sections; draft L1 validates (with version)", () => {
    initProject({ root, hosts: ["grok"] });
    const l0 = readFileSync(
      join(root, ".homer/contracts/_draft/L0.md"),
      "utf8",
    );
    expect(parseL0(l0)).toEqual({ ok: true });

    const l1Raw = JSON.parse(
      readFileSync(join(root, ".homer/contracts/_draft/L1.json"), "utf8"),
    );
    expect(() => validateL1(l1Raw)).not.toThrow();
  });

  it("orchestrate skill contains freeze, gate, claim, no-peer, contract paths", () => {
    initProject({ root, hosts: ["grok"] });
    const text = readFileSync(
      join(root, ".agents/skills/homer-orchestrate/SKILL.md"),
      "utf8",
    );
    expect(text).toMatch(/homer freeze/i);
    expect(text).toMatch(/homer gate/i);
    expect(text).toMatch(/homer claim/i);
    expect(text).toMatch(/human/i);
    expect(text).toMatch(/peer/i);
    expect(text).toContain(".homer/contracts/_draft/L0.md");
    expect(text).toContain(".homer/contracts/_draft/L1.json");
    expect(text).toMatch(/full/i);
    expect(text).toMatch(/skills-only|sequential/i);
    expect(text).toMatch(/return\.json/);
    expect(text).toMatch(/lease|claim/i);
  });

  it("implementer skill contains cold-start, contracts ban, return.json, open_questions", () => {
    initProject({ root, hosts: ["kimi"] });
    const text = readFileSync(
      join(root, ".kimi/skills/homer-implementer/SKILL.md"),
      "utf8",
    );
    expect(text).toMatch(/cold-start/i);
    expect(text).toMatch(/contracts/i);
    expect(text).toMatch(/return\.json/);
    expect(text).toMatch(/open_questions/);
    expect(text).toMatch(/peer/i);
  });

  it("second init without force does not wipe frozen contracts or overwrite draft/skills", async () => {
    initProject({ root, hosts: ["grok", "kimi"] });

    // Simulate a frozen version directory + current pointer
    const v001 = join(root, ".homer/contracts/v001");
    await mkdir(v001, { recursive: true });
    await writeFile(join(v001, "L0.md"), "## frozen\n", "utf8");
    await writeFile(
      join(root, ".homer/contracts/current.json"),
      JSON.stringify({
        version: "v001",
        frozen_at: "2026-08-05T00:00:00.000Z",
        approved_by: "human",
      }),
      "utf8",
    );

    // User-modified draft + skill
    const draftL0 = join(root, ".homer/contracts/_draft/L0.md");
    await writeFile(draftL0, "# user draft\n## 目标\ncustom\n", "utf8");
    const skillPath = join(
      root,
      ".agents/skills/homer-orchestrate/SKILL.md",
    );
    await writeFile(skillPath, "# user skill\n", "utf8");

    const result = initProject({
      root,
      hosts: ["grok", "kimi"],
      force: false,
    });

    expect(await readFile(join(v001, "L0.md"), "utf8")).toBe("## frozen\n");
    expect(existsSync(join(root, ".homer/contracts/current.json"))).toBe(true);
    expect(await readFile(draftL0, "utf8")).toContain("user draft");
    expect(await readFile(skillPath, "utf8")).toBe("# user skill\n");

    // Should not re-list those as created
    expect(result.created).not.toContain(".homer/contracts/_draft/L0.md");
    expect(result.created).not.toContain(
      ".agents/skills/homer-orchestrate/SKILL.md",
    );
  });

  it("force overwrites draft and skills but does not remove frozen contract dirs", async () => {
    initProject({ root, hosts: ["grok"] });
    const v001 = join(root, ".homer/contracts/v001");
    await mkdir(v001, { recursive: true });
    await writeFile(join(v001, "marker.txt"), "keep", "utf8");

    const draftL0 = join(root, ".homer/contracts/_draft/L0.md");
    await writeFile(draftL0, "# user draft\n", "utf8");

    initProject({ root, hosts: ["grok"], force: true });

    expect(await readFile(join(v001, "marker.txt"), "utf8")).toBe("keep");
    const restored = await readFile(draftL0, "utf8");
    expect(restored).not.toContain("user draft");
    expect(parseL0(restored)).toEqual({ ok: true });
  });

  it("template skill files on disk contain required keywords", () => {
    const t = resolveTemplatesDir();
    const orch = readFileSync(
      join(t, "skills", "homer-orchestrate", "SKILL.md"),
      "utf8",
    );
    const imp = readFileSync(
      join(t, "skills", "homer-implementer", "SKILL.md"),
      "utf8",
    );
    for (const needle of [
      "homer freeze",
      "homer gate",
      "homer claim",
      "peer",
      "return.json",
    ]) {
      expect(orch.toLowerCase()).toContain(needle.toLowerCase());
    }
    for (const needle of [
      "cold-start",
      "return.json",
      "open_questions",
      "contracts",
    ]) {
      expect(imp.toLowerCase()).toContain(needle.toLowerCase());
    }
  });
});
