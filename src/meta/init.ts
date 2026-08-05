import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { atomicWriteJson, atomicWriteText } from "../fsutil.js";
import { writeConfig } from "./board.js";
import { MetaError } from "./errors.js";
import {
  briefsDir,
  metaDir,
  outcomesDir,
  playbooksDir,
  proposalsDir,
  statsDir,
  wavesDir,
} from "./paths.js";
import type { MetaConfig } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const DEFAULT_CONFIG: MetaConfig = {
  schema_version: 1,
  brief_max_playbooks: 10,
  brief_recent_waves: 5,
  proposal_ruleset: "default-v1",
  path_prefix_depth: 2,
  metrics: {
    primary: ["M1", "M2", "M3"],
    guardrails: ["M4", "M5"],
  },
  allow_multi_open_waves: true,
  strict_validate_default: false,
};

const README = `# .homer-meta

Homer-meta board: strategy memory for dispatch (D1/D2/D5).

- outcomes/ — claim-level gate results
- waves/ — wave open/close + reports
- briefs/ — planner briefs
- stats/ — rebuilt counters
- proposals/ — auto drafts (C2)
- playbooks/ — human-promoted strategies

Homer control plane remains in \`.homer/\`. This directory is optional.
`;

function templateSkillPath(): string {
  return join(
    __dirname,
    "..",
    "..",
    "templates",
    "skills",
    "homer-meta",
    "SKILL.md",
  );
}

export async function initMeta(opts: {
  root: string;
  force?: boolean;
  withSkills?: boolean;
  hosts?: string[];
}): Promise<{ created: boolean }> {
  const dir = metaDir(opts.root);
  const existed = existsSync(dir);

  if (existed && !opts.force) {
    // ensure subdirs
    for (const d of [
      outcomesDir(opts.root),
      wavesDir(opts.root),
      briefsDir(opts.root),
      statsDir(opts.root),
      proposalsDir(opts.root),
      playbooksDir(opts.root),
    ]) {
      mkdirSync(d, { recursive: true });
    }
  } else {
    mkdirSync(dir, { recursive: true });
    for (const d of [
      outcomesDir(opts.root),
      wavesDir(opts.root),
      briefsDir(opts.root),
      statsDir(opts.root),
      proposalsDir(opts.root),
      playbooksDir(opts.root),
    ]) {
      mkdirSync(d, { recursive: true });
    }
    await writeConfig(opts.root, DEFAULT_CONFIG);
    await atomicWriteText(join(dir, "README.md"), README);
    await atomicWriteJson(join(statsDir(opts.root), "global.json"), {
      schema_version: 1,
      updated_at: new Date().toISOString(),
      waves_closed: 0,
      outcomes_total: 0,
      gate_passed: 0,
      gate_failed: 0,
      promoted_playbooks: 0,
      proposals_total: 0,
      proposals_promoted: 0,
      proposals_rejected: 0,
      lease_conflicts_total: 0,
    });
    await atomicWriteJson(join(statsDir(opts.root), "by_error_code.json"), {
      schema_version: 1,
      counts: {},
    });
    await atomicWriteJson(join(statsDir(opts.root), "by_path_prefix.json"), {
      schema_version: 1,
      prefixes: {},
    });
  }

  if (opts.withSkills) {
    installSkills(opts.root, opts.hosts ?? ["grok", "kimi"], opts.force);
  }

  return { created: !existed || Boolean(opts.force) };
}

function installSkills(root: string, hosts: string[], force?: boolean): void {
  let skillBody: string;
  try {
    skillBody = readFileSync(templateSkillPath(), "utf8");
  } catch {
    throw new MetaError(
      "GENERIC",
      "missing templates/skills/homer-meta/SKILL.md",
    );
  }

  const targets: string[] = [];
  if (hosts.includes("grok") || hosts.includes("agents")) {
    targets.push(join(root, ".agents", "skills", "homer-meta", "SKILL.md"));
  }
  if (hosts.includes("kimi")) {
    targets.push(join(root, ".kimi", "skills", "homer-meta", "SKILL.md"));
  }
  // always write shared agents path
  if (!targets.some((t) => t.includes(".agents"))) {
    targets.push(join(root, ".agents", "skills", "homer-meta", "SKILL.md"));
  }

  for (const t of targets) {
    if (existsSync(t) && !force) continue;
    mkdirSync(dirname(t), { recursive: true });
    writeFileSync(t, skillBody, "utf8");
  }

  // patch orchestrate optional section
  const orchPaths = [
    join(root, ".agents", "skills", "homer-orchestrate", "SKILL.md"),
    join(root, ".kimi", "skills", "homer-orchestrate", "SKILL.md"),
  ];
  const marker = "## Optional: Homer-meta";
  const section = `

## Optional: Homer-meta (dispatch self-improvement)

If \`.homer-meta/config.json\` exists:
- Before drafting L0: run \`homer-meta prepare\` and read the brief.
- After freeze: \`homer-meta wave open\` with brief_id/hash.
- After each gate: \`record-outcome\` (on gate fail pass CLI JSON via --from-cli-json).
- On claim lease conflict: \`record-event --kind lease_conflict\` (no fake outcome).
- After wave: \`wave close\`; surface proposals to human for promote/reject.
If meta is absent, continue as today — Homer alone is valid.
`;

  for (const p of orchPaths) {
    if (!existsSync(p)) continue;
    const body = readFileSync(p, "utf8");
    if (body.includes(marker)) continue;
    writeFileSync(p, body.trimEnd() + section, "utf8");
  }
}
