import {
  copyFileSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  claimsDir,
  contractsDir,
  draftDir,
  evidenceDir,
  homerDir,
  packetsDir,
} from "./board.js";
import type { HomerConfig } from "./types.js";

export type InitHost = "grok" | "kimi" | "agents";

export interface InitProjectOpts {
  root: string;
  hosts?: InitHost[];
  force?: boolean;
}

export interface InitProjectResult {
  created: string[];
}

/** Neutral project skills only; opt-in kimi/grok via --hosts. */
const DEFAULT_HOSTS: InitHost[] = ["agents"];

const SKILL_NAMES = ["homer-orchestrate", "homer-implementer"] as const;

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Resolve package templates/ directory (works from src/ under vitest and dist/ after build).
 */
export function resolveTemplatesDir(): string {
  const candidates = [
    join(__dirname, "..", "templates"),
    join(__dirname, "..", "..", "templates"),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error(
    `Homer templates directory not found (searched: ${candidates.join(", ")})`,
  );
}

/** Host → project-relative skill root(s) for installed SKILL.md files. */
export function skillRootsForHost(host: InitHost): string[] {
  switch (host) {
    case "grok":
    case "agents":
      return [join(".agents", "skills")];
    case "kimi":
      return [join(".kimi", "skills")];
    default: {
      const _exhaustive: never = host;
      return _exhaustive;
    }
  }
}

function uniqueHosts(hosts: InitHost[]): InitHost[] {
  const seen = new Set<InitHost>();
  const out: InitHost[] = [];
  for (const h of hosts) {
    if (!seen.has(h)) {
      seen.add(h);
      out.push(h);
    }
  }
  return out;
}

function ensureDir(abs: string, created: string[], rel: string): void {
  if (!existsSync(abs)) {
    mkdirSync(abs, { recursive: true });
    created.push(rel.replace(/\\/g, "/"));
  } else {
    mkdirSync(abs, { recursive: true });
  }
}

/**
 * Write file if missing, or if force. Returns true if written.
 */
function writeIfAllowed(
  abs: string,
  content: string,
  force: boolean,
  created: string[],
  rel: string,
): boolean {
  if (existsSync(abs) && !force) return false;
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, "utf8");
  created.push(rel.replace(/\\/g, "/"));
  return true;
}

function copyIfAllowed(
  from: string,
  abs: string,
  force: boolean,
  created: string[],
  rel: string,
): boolean {
  if (existsSync(abs) && !force) return false;
  mkdirSync(dirname(abs), { recursive: true });
  copyFileSync(from, abs);
  created.push(rel.replace(/\\/g, "/"));
  return true;
}

function homerReadme(): string {
  return `# Homer blackboard

This directory is the Homer control-plane board for this repository.

| Path | Purpose |
|------|---------|
| \`config.json\` | Project hosts and path_match |
| \`contracts/\` | Frozen L0/L1 versions + \`_draft\` + \`current.json\` |
| \`claims/\` | Active and historical path leases |
| \`packets/\` | Per-claim cold-start packets |
| \`evidence/\` | Per-claim \`return.json\` and artifacts |

**Workflow:** edit \`contracts/_draft\` → human approves L0 → \`homer freeze\` →
\`homer claim\` → implementers write evidence → \`homer gate --claim <id>\`.

Do not hand-edit frozen \`contracts/v*/\` or \`current.json\` from implementer
subagents. See installed host skills (\`homer-orchestrate\`, \`homer-implementer\`).
`;
}

function buildConfig(hosts: InitHost[]): HomerConfig {
  const default_host =
    hosts.includes("agents")
      ? "agents"
      : hosts.includes("grok")
        ? "grok"
        : (hosts[0] ?? "agents");
  return {
    schema_version: 1,
    hosts: [...hosts],
    default_host,
    path_match: "glob",
  };
}

/**
 * Initialize a Homer project under `root`: `.homer/` layout, draft L0/L1 templates,
 * and host skill installs. Default host is `agents` → `.agents/skills` only;
 * pass `kimi` / `grok` to also install host-specific trees (Kimi → `.kimi/skills`).
 *
 * Without `force`, existing files are skipped (never wipe frozen contract versions).
 */
export function initProject(opts: InitProjectOpts): InitProjectResult {
  const root = opts.root;
  const force = opts.force === true;
  const hosts = uniqueHosts(opts.hosts?.length ? opts.hosts : DEFAULT_HOSTS);
  const created: string[] = [];
  const templates = resolveTemplatesDir();

  // Layout directories
  ensureDir(homerDir(root), created, ".homer");
  ensureDir(contractsDir(root), created, ".homer/contracts");
  ensureDir(draftDir(root), created, ".homer/contracts/_draft");
  ensureDir(claimsDir(root), created, ".homer/claims");
  ensureDir(packetsDir(root), created, ".homer/packets");
  ensureDir(evidenceDir(root), created, ".homer/evidence");

  // README + config
  writeIfAllowed(
    join(homerDir(root), "README.md"),
    homerReadme(),
    force,
    created,
    ".homer/README.md",
  );

  const config = buildConfig(hosts);
  writeIfAllowed(
    join(homerDir(root), "config.json"),
    `${JSON.stringify(config, null, 2)}\n`,
    force,
    created,
    ".homer/config.json",
  );

  // Draft templates — skip if path exists unless force (never touch contracts/v*)
  copyIfAllowed(
    join(templates, "draft", "L0.md"),
    join(draftDir(root), "L0.md"),
    force,
    created,
    ".homer/contracts/_draft/L0.md",
  );
  copyIfAllowed(
    join(templates, "draft", "L1.json"),
    join(draftDir(root), "L1.json"),
    force,
    created,
    ".homer/contracts/_draft/L1.json",
  );

  // Skills per host (grok + agents share .agents/skills; copy once per unique root)
  const skillRootsWritten = new Set<string>();
  for (const host of hosts) {
    for (const skillRoot of skillRootsForHost(host)) {
      const key = skillRoot.replace(/\\/g, "/");
      if (skillRootsWritten.has(key)) continue;
      skillRootsWritten.add(key);
      for (const name of SKILL_NAMES) {
        const rel = join(skillRoot, name, "SKILL.md");
        const abs = join(root, rel);
        const src = join(templates, "skills", name, "SKILL.md");
        copyIfAllowed(src, abs, force, created, rel);
      }
    }
  }

  return { created };
}
