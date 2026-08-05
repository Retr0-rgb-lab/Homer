import { atomicWriteText } from "../fsutil.js";
import {
  listPlaybooks,
  listWaves,
  readStatsByError,
  readStatsGlobal,
  readWaveReport,
  writeBrief,
} from "./board.js";
import { briefMdPath } from "./paths.js";
import { hashBrief } from "./hash.js";
import { readConfig } from "./board.js";
import type { Brief } from "./types.js";

export async function prepareBrief(opts: {
  root: string;
  briefId?: string;
  waveHint?: string;
}): Promise<Brief> {
  const config = readConfig(opts.root);
  const maxPb = config.brief_max_playbooks;
  const recentN = config.brief_recent_waves;

  const playbooks = listPlaybooks(opts.root)
    .filter((p) => p.status === "active")
    .sort((a, b) => b.priority - a.priority)
    .slice(0, maxPb);

  const d1: string[] = [];
  const d2: string[] = [];
  const d5: string[] = [];
  const applied: Brief["playbooks_applied"] = [];

  for (const pb of playbooks) {
    applied.push({ id: pb.playbook_id, title: pb.title, score: pb.priority });
    if (pb.kind === "decomposition") d1.push(pb.body);
    else if (pb.kind === "path_split") d2.push(pb.body);
    else if (pb.kind === "recovery") d5.push(pb.body);
  }

  const stats = readStatsGlobal(opts.root);
  const byErr = readStatsByError(opts.root);
  if (byErr?.counts) {
    const top = Object.entries(byErr.counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    for (const [code, n] of top) {
      d5.push(`[stat] error_code ${code} x${n}`);
    }
  }

  const closed = listWaves(opts.root)
    .filter((w) => w.status === "closed" || w.status === "aborted")
    .sort((a, b) =>
      (b.closed_at ?? b.opened_at).localeCompare(a.closed_at ?? a.opened_at),
    )
    .slice(0, recentN);

  const recent_waves: Record<string, unknown>[] = [];
  for (const w of closed) {
    const r = readWaveReport(opts.root, w.wave_id);
    if (r) {
      recent_waves.push({
        wave_id: w.wave_id,
        m1: r.m1_repeat_failure,
        m2: r.m2_parallel_friction,
        m3_summary: r.m3_recovery,
      });
      if (
        r.m1_repeat_failure.repeat_rate !== null &&
        r.m1_repeat_failure.repeat_rate > 0
      ) {
        d1.push(
          `[repeat] wave ${w.wave_id} repeat_rate=${r.m1_repeat_failure.repeat_rate}`,
        );
      }
    }
  }

  if (d1.length === 0 && d2.length === 0 && d5.length === 0) {
    d2.push(
      "[default] Prefer path-disjoint claims; on gate fail prefer retry_same_claim before escalate_contract.",
    );
  }

  const briefId =
    opts.briefId ?? `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  const partial: Record<string, unknown> = {
    schema_version: 1,
    brief_id: briefId,
    created_at: new Date().toISOString(),
    wave_hint: opts.waveHint,
    d1_decomposition_hints: d1,
    d2_path_split_hints: d2,
    d5_recovery_hints: d5,
    playbooks_applied: applied,
    stats_snapshot: {
      global: stats,
      top_errors: byErr?.counts ?? {},
    },
    recent_waves,
    raw_refs: [".homer-meta/stats", ".homer-meta/playbooks"],
  };

  const brief_hash = hashBrief(partial);
  const brief = { ...partial, brief_hash } as unknown as Brief;
  await writeBrief(opts.root, brief);

  const md = [
    `# Planner Brief ${briefId}`,
    "",
    `hash: \`${brief_hash}\``,
    "",
    "## D1 Decomposition",
    ...d1.map((x) => `- ${x}`),
    "",
    "## D2 Path split",
    ...d2.map((x) => `- ${x}`),
    "",
    "## D5 Recovery",
    ...d5.map((x) => `- ${x}`),
    "",
    "## Stats snapshot",
    "```json",
    JSON.stringify(partial.stats_snapshot, null, 2),
    "```",
    "",
    "## Recent waves",
    "```json",
    JSON.stringify(recent_waves, null, 2),
    "```",
    "",
  ].join("\n");
  await atomicWriteText(briefMdPath(opts.root, briefId), md);

  return brief;
}
