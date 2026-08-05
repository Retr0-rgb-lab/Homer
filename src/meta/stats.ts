import {
  listOutcomes,
  listPlaybooks,
  listProposals,
  listWaves,
  writeStatsByError,
  writeStatsByPrefix,
  writeStatsGlobal,
  readConfig,
} from "./board.js";
import { pathPrefix } from "./map-error.js";
import type { StatsGlobal } from "./types.js";

export async function rebuildStats(root: string): Promise<StatsGlobal> {
  const config = readConfig(root);
  const depth = config.path_prefix_depth ?? 2;
  const outcomes = listOutcomes(root);
  const waves = listWaves(root);
  const proposals = listProposals(root);
  const playbooks = listPlaybooks(root);

  const byError: Record<string, number> = {};
  const prefixes: Record<
    string,
    { path_failures: number; lease_conflicts_noted: number; claims: number }
  > = {};

  let gate_passed = 0;
  let gate_failed = 0;

  for (const o of outcomes) {
    if (o.gate_result === "passed") gate_passed += 1;
    if (o.gate_result === "failed") gate_failed += 1;
    if (o.error_code) {
      byError[o.error_code] = (byError[o.error_code] ?? 0) + 1;
    }
    for (const p of o.allowed_paths ?? o.files_touched ?? []) {
      const pref = pathPrefix(p, depth);
      if (!prefixes[pref]) {
        prefixes[pref] = {
          path_failures: 0,
          lease_conflicts_noted: 0,
          claims: 0,
        };
      }
      prefixes[pref].claims += 1;
      if (o.failure_class === "path") {
        prefixes[pref].path_failures += 1;
      }
    }
  }

  let lease_conflicts_total = 0;
  for (const w of waves) {
    const n = w.dispatch_log.lease_conflict_notes ?? 0;
    lease_conflicts_total += n;
  }

  const stats: StatsGlobal = {
    schema_version: 1,
    updated_at: new Date().toISOString(),
    waves_closed: waves.filter(
      (w) => w.status === "closed" || w.status === "aborted",
    ).length,
    outcomes_total: outcomes.length,
    gate_passed,
    gate_failed,
    promoted_playbooks: playbooks.filter((p) => p.status === "active").length,
    proposals_total: proposals.length,
    proposals_promoted: proposals.filter((p) => p.status === "promoted").length,
    proposals_rejected: proposals.filter((p) => p.status === "rejected").length,
    lease_conflicts_total,
  };

  await writeStatsGlobal(root, stats);
  await writeStatsByError(root, { schema_version: 1, counts: byError });
  await writeStatsByPrefix(root, { schema_version: 1, prefixes });
  return stats;
}
