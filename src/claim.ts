import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import {
  claimPath,
  listActiveClaims,
  readClaim,
  readCurrent,
  readL1,
  writeClaim,
} from "./board.js";
import { HomerError } from "./errors.js";
import { withClaimsLock } from "./lock.js";
import { conflicts, conflictsPattern, covers } from "./lease.js";
import { normalizeRepoPath } from "./paths.js";
import type { Claim, L1 } from "./types.js";

export async function createClaim(opts: {
  root: string;
  paths: string[];
  owner: string;
  id?: string;
  extraForbidden?: string[];
}): Promise<Claim> {
  const { root, owner } = opts;

  try {
    return await withClaimsLock(root, async () => {
      const current = readCurrent(root);
      if (!current) {
        throw new HomerError(
          "UNFROZEN",
          "no frozen contract (missing contracts/current.json)",
        );
      }

      if (!opts.paths || opts.paths.length === 0) {
        throw new HomerError(
          "PATH_NOT_ALLOWED",
          "claim requires at least one path",
        );
      }

      const allowed_paths = opts.paths.map(normalizeRepoPath);
      const l1 = readL1(root, current.version);

      const forbidden_paths = uniqueNormalized([
        ...l1.forbidden_paths,
        ...(opts.extraForbidden ?? []),
      ]);

      const id = opts.id ?? `claim-${randomUUID()}`;
      if (existsSync(claimPath(root, id))) {
        throw new HomerError("CLAIM_EXISTS", `claim already exists: ${id}`);
      }

      // Budget
      const active = listActiveClaims(root);
      const maxClaims = l1.budget?.max_claims;
      if (typeof maxClaims === "number" && active.length >= maxClaims) {
        throw new HomerError(
          "BUDGET_EXCEEDED",
          `active claims ${active.length} >= max_claims ${maxClaims}`,
          { max_claims: maxClaims, active: active.length },
        );
      }

      // Subset / forbidden intersect (03 §2.3)
      for (const G of allowed_paths) {
        const covered = l1.allowed_paths.some((H) => covers(H, G));
        if (!covered) {
          throw new HomerError(
            "PATH_NOT_ALLOWED",
            `claim path not covered by L1.allowed_paths: ${G}`,
            { path: G, allowed: l1.allowed_paths },
          );
        }
        for (const F of forbidden_paths) {
          if (conflictsPattern(G, F)) {
            throw new HomerError(
              "PATH_NOT_ALLOWED",
              `claim path conflicts with forbidden: ${G} vs ${F}`,
              { path: G, forbidden: F },
            );
          }
        }
      }

      // Conflicts with other active∧current claims (03 §2.1)
      for (const other of active) {
        if (conflicts(allowed_paths, other.allowed_paths)) {
          throw new HomerError(
            "CLAIM_CONFLICT",
            `path lease conflicts with active claim ${other.id}`,
            {
              other_id: other.id,
              paths: allowed_paths,
              other_paths: other.allowed_paths,
            },
          );
        }
      }

      // single_owner (03 §2.2)
      checkSingleOwner(allowed_paths, l1, active);

      const now = new Date().toISOString();
      const claim: Claim = {
        schema_version: 1,
        id,
        contract_version: current.version,
        allowed_paths,
        forbidden_paths,
        status: "active",
        owner,
        created_at: now,
        updated_at: now,
      };

      await writeClaim(root, claim);
      return claim;
    });
  } catch (e) {
    if (e instanceof Error && e.message === "claims lock timeout") {
      throw new HomerError("CLAIM_CONFLICT", "claims lock timeout");
    }
    throw e;
  }
}

function checkSingleOwner(
  allowed_paths: string[],
  l1: L1,
  active: Claim[],
): void {
  for (const S of l1.single_owner_paths) {
    if (!conflicts(allowed_paths, [S])) continue;
    for (const other of active) {
      if (conflicts(other.allowed_paths, [S])) {
        throw new HomerError(
          "SINGLE_OWNER_CONFLICT",
          `single_owner path already claimed: ${S} by ${other.id}`,
          { path: S, other_id: other.id },
        );
      }
    }
  }
}

export async function releaseClaim(opts: {
  root: string;
  id: string;
  status?: "released" | "failed";
}): Promise<Claim> {
  const claim = readClaim(opts.root, opts.id);
  const target = opts.status ?? "released";

  // Idempotent: already terminal → do not change status (may refresh updated_at).
  if (
    claim.status === "released" ||
    claim.status === "completed" ||
    claim.status === "failed"
  ) {
    const refreshed: Claim = {
      ...claim,
      updated_at: new Date().toISOString(),
    };
    await writeClaim(opts.root, refreshed);
    return refreshed;
  }

  const updated: Claim = {
    ...claim,
    status: target,
    updated_at: new Date().toISOString(),
  };
  await writeClaim(opts.root, updated);
  return updated;
}

function uniqueNormalized(paths: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of paths) {
    const n = normalizeRepoPath(p);
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}
