import { listActiveClaims, readCurrent } from "../board.js";
import type { GlobalOpts } from "./context.js";
import { emitOk, requireRepoRoot } from "./context.js";

export async function cmdStatus(g: GlobalOpts): Promise<void> {
  const root = requireRepoRoot(g);
  const current = readCurrent(root);
  const claims = listActiveClaims(root);

  const contract = current ? current.version : "UNFROZEN";
  const claimSummaries = claims.map((c) => ({
    id: c.id,
    paths: c.allowed_paths,
    owner: c.owner,
  }));

  if (g.json) {
    emitOk(g, "", {
      contract,
      current: current ?? null,
      active_claims: claimSummaries,
    });
    return;
  }

  const lines: string[] = [`contract: ${contract}`];
  if (current) {
    lines.push(`  frozen_at: ${current.frozen_at}`);
    lines.push(`  approved_by: ${current.approved_by}`);
  }
  lines.push(`active claims: ${claimSummaries.length}`);
  for (const c of claimSummaries) {
    lines.push(`  - ${c.id} owner=${c.owner} paths=${c.paths.join(",")}`);
  }
  g.io.log(lines.join("\n"));
}
