import {
  listOutcomes,
  listWaves,
  readBrief,
  readHomerCurrent,
  readWave,
  writeWave,
  writeWaveReport,
} from "./board.js";
import { MetaError } from "./errors.js";
import { hashBrief } from "./hash.js";
import { runProposalRules } from "./proposals.js";
import { rebuildStats } from "./stats.js";
import type {
  DispatchLog,
  GateResult,
  Outcome,
  Wave,
  WaveReport,
} from "./types.js";

export async function openWave(opts: {
  root: string;
  waveId: string;
  briefId: string;
  claims?: string[];
  dispatchLog?: Partial<DispatchLog>;
  owner?: string;
}): Promise<Wave> {
  if (readWave(opts.root, opts.waveId)) {
    throw new MetaError("WAVE_EXISTS", `wave ${opts.waveId} already exists`);
  }
  const current = readHomerCurrent(opts.root);
  if (!current) {
    throw new MetaError(
      "HOMER_UNFROZEN",
      "no frozen contract (.homer/contracts/current.json)",
    );
  }
  const brief = readBrief(opts.root, opts.briefId);
  if (!brief) {
    throw new MetaError("BRIEF_MISSING", `brief ${opts.briefId} not found`);
  }
  const recomputed = hashBrief(brief as unknown as Record<string, unknown>);
  if (recomputed !== brief.brief_hash) {
    throw new MetaError(
      "BRIEF_HASH_MISMATCH",
      `brief ${opts.briefId} hash mismatch`,
    );
  }

  const wave: Wave = {
    schema_version: 1,
    wave_id: opts.waveId,
    status: "open",
    opened_at: new Date().toISOString(),
    contract_version: current.version,
    brief_id: opts.briefId,
    brief_hash: brief.brief_hash,
    planned_claims: opts.claims ?? [],
    dispatch_log: {
      decomposition_summary:
        opts.dispatchLog?.decomposition_summary ?? "",
      parallel_groups: opts.dispatchLog?.parallel_groups ?? [],
      serial_reason: opts.dispatchLog?.serial_reason,
      path_split_notes: opts.dispatchLog?.path_split_notes,
      d5_default_recovery: opts.dispatchLog?.d5_default_recovery,
      lease_conflict_notes: opts.dispatchLog?.lease_conflict_notes ?? 0,
    },
    owner: opts.owner,
    events: [],
  };

  await writeWave(opts.root, wave);
  return wave;
}

export async function setWaveClaims(opts: {
  root: string;
  waveId: string;
  claims: string[];
  merge?: boolean;
}): Promise<Wave> {
  const wave = readWave(opts.root, opts.waveId);
  if (!wave) {
    throw new MetaError("WAVE_NOT_FOUND", `wave ${opts.waveId} not found`);
  }
  if (wave.status !== "open") {
    throw new MetaError("WAVE_NOT_OPEN", `wave ${opts.waveId} is ${wave.status}`);
  }
  const planned = opts.merge
    ? [...new Set([...wave.planned_claims, ...opts.claims])]
    : opts.claims;
  const updated = { ...wave, planned_claims: planned };
  await writeWave(opts.root, updated);
  return updated;
}

function computeM1(
  waveOutcomes: Outcome[],
  priorWaves: Wave[],
  allOutcomes: Outcome[],
  window: number,
): WaveReport["m1_repeat_failure"] {
  const by_class: Record<string, number> = {};
  for (const o of waveOutcomes) {
    if (o.gate_result !== "failed" || !o.failure_class) continue;
    by_class[o.failure_class] = (by_class[o.failure_class] ?? 0) + 1;
  }
  const closed = priorWaves
    .filter((w) => w.status === "closed" || w.status === "aborted")
    .sort((a, b) => (a.closed_at ?? a.opened_at).localeCompare(b.closed_at ?? b.opened_at));
  const windowWaves = closed.slice(-window);
  const priorClasses = new Set<string>();
  for (const w of windowWaves) {
    for (const o of allOutcomes.filter((x) => x.wave_id === w.wave_id)) {
      if (o.failure_class) priorClasses.add(o.failure_class);
    }
  }
  const classes = Object.keys(by_class);
  if (classes.length === 0) {
    return { by_class, repeat_rate: null, window_waves: windowWaves.length };
  }
  const repeats = classes.filter((c) => priorClasses.has(c)).length;
  return {
    by_class,
    repeat_rate: repeats / classes.length,
    window_waves: windowWaves.length,
  };
}

export async function closeWave(opts: {
  root: string;
  waveId: string;
  abort?: boolean;
}): Promise<{ wave: Wave; report: WaveReport; proposalIds: string[] }> {
  const wave = readWave(opts.root, opts.waveId);
  if (!wave) {
    throw new MetaError("WAVE_NOT_FOUND", `wave ${opts.waveId} not found`);
  }
  if (wave.status !== "open") {
    throw new MetaError("WAVE_NOT_OPEN", `wave ${opts.waveId} is ${wave.status}`);
  }

  const allOutcomes = listOutcomes(opts.root);
  const waveOutcomes = allOutcomes.filter((o) => o.wave_id === opts.waveId);
  const claimIds = new Set([
    ...wave.planned_claims,
    ...waveOutcomes.map((o) => o.claim_id),
  ]);

  const claims = [...claimIds].map((id) => {
    const o = waveOutcomes.find((x) => x.claim_id === id);
    return {
      claim_id: id,
      gate_result: (o?.gate_result ?? "skipped") as GateResult,
      failure_class: o?.failure_class,
      recovery_action: o?.recovery_action,
      error_code: o?.error_code,
    };
  });

  const failed = waveOutcomes.filter((o) => o.gate_result === "failed");
  const by_action: Record<string, number> = {};
  let escalations = 0;
  let retries = 0;
  for (const o of failed) {
    const a = o.recovery_action ?? "none";
    by_action[a] = (by_action[a] ?? 0) + 1;
    if (a === "escalate_contract") escalations += 1;
    if (a === "retry_same_claim") retries += 1;
  }

  const allWaves = listWaves(opts.root).filter((w) => w.wave_id !== opts.waveId);
  const m1 = computeM1(waveOutcomes, allWaves, allOutcomes, 3);

  const brief = readBrief(opts.root, wave.brief_id);
  let hashOk = false;
  if (brief) {
    hashOk =
      hashBrief(brief as unknown as Record<string, unknown>) ===
      wave.brief_hash;
  }

  const events_summary: Record<string, number> = {};
  for (const e of wave.events ?? []) {
    events_summary[e.kind] = (events_summary[e.kind] ?? 0) + 1;
  }

  const closed: Wave = {
    ...wave,
    status: opts.abort ? "aborted" : "closed",
    closed_at: new Date().toISOString(),
  };
  await writeWave(opts.root, closed);

  // Generate proposals after status closed so rules see this wave as terminal
  const proposalIds = await runProposalRules(opts.root, closed, waveOutcomes);

  const report: WaveReport = {
    schema_version: 1,
    wave_id: opts.waveId,
    generated_at: new Date().toISOString(),
    m1_repeat_failure: m1,
    m2_parallel_friction: {
      count: wave.dispatch_log.lease_conflict_notes ?? 0,
      serial_forced: Boolean(wave.dispatch_log.serial_reason),
    },
    m3_recovery: {
      by_action,
      escalations,
      retry_ratio: failed.length === 0 ? null : retries / failed.length,
    },
    guard_m4_brief: {
      ok: hashOk,
      brief_id: wave.brief_id,
      brief_hash: wave.brief_hash,
      playbooks_applied: brief?.playbooks_applied.map((p) => p.id) ?? [],
    },
    guard_m5_proposals: {
      proposal_count: proposalIds.length,
      proposal_ids: proposalIds,
    },
    claims,
    events_summary,
    proposal_ids: proposalIds,
  };

  await writeWaveReport(opts.root, report);
  await rebuildStats(opts.root);
  return { wave: closed, report, proposalIds };
}
