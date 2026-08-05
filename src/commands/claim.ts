import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClaim } from "../claim.js";
import { HomerError } from "../errors.js";
import type { GlobalOpts } from "./context.js";
import { emitOk, requireRepoRoot } from "./context.js";

export async function cmdClaim(
  g: GlobalOpts,
  opts: {
    paths?: string;
    owner?: string;
    id?: string;
    from?: string;
  },
): Promise<void> {
  const root = requireRepoRoot(g);

  let paths: string[] | undefined;
  let owner: string | undefined;
  let id: string | undefined = opts.id;

  if (opts.from) {
    const file = resolve(g.cwd, opts.from);
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      throw new HomerError(
        "SCHEMA_INVALID",
        `cannot read claim file: ${file}`,
        e,
      );
    }
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.paths)) {
      paths = obj.paths.map(String);
    } else if (Array.isArray(obj.allowed_paths)) {
      paths = obj.allowed_paths.map(String);
    }
    if (typeof obj.owner === "string") owner = obj.owner;
    if (typeof obj.id === "string" && !id) id = obj.id;
  }

  if (opts.paths) {
    paths = opts.paths
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
  }
  if (opts.owner) owner = opts.owner;

  if (!paths || paths.length === 0) {
    throw new UsageError("claim requires --paths or --from with paths");
  }
  if (!owner) {
    throw new UsageError("claim requires --owner or --from with owner");
  }

  const claim = await createClaim({ root, paths, owner, id });
  emitOk(g, `OK claim id=${claim.id}`, {
    id: claim.id,
    status: claim.status,
    paths: claim.allowed_paths,
    owner: claim.owner,
    contract_version: claim.contract_version,
  });
}

/** Thrown for CLI usage mistakes (exit 2). */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}
