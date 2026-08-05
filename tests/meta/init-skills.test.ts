import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { initMeta } from "../../src/meta/init.js";
import { mkdirSync, writeFileSync } from "node:fs";

describe("homer-meta init --with-skills", () => {
  it("installs homer-meta skill and patches orchestrate if present", async () => {
    const root = mkdtempSync(join(tmpdir(), "meta-skills-"));
    mkdirSync(join(root, ".agents", "skills", "homer-orchestrate"), {
      recursive: true,
    });
    writeFileSync(
      join(root, ".agents", "skills", "homer-orchestrate", "SKILL.md"),
      "# Homer Orchestrate\n\nBase content.\n",
    );

    await initMeta({
      root,
      withSkills: true,
      hosts: ["grok", "kimi"],
    });

    expect(
      existsSync(join(root, ".agents", "skills", "homer-meta", "SKILL.md")),
    ).toBe(true);
    const orch = readFileSync(
      join(root, ".agents", "skills", "homer-orchestrate", "SKILL.md"),
      "utf8",
    );
    expect(orch).toMatch(/Optional: Homer-meta/);
  });
});
