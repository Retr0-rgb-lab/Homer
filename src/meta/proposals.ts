import {
  listOutcomes,
  listProposals,
  listWaves,
  writeProposal,
  writePlaybook,
  readProposal,
  readPlaybook,
} from "./board.js";
import { MetaError } from "./errors.js";
import { proposalId } from "./hash.js";
import { pathPrefix } from "./map-error.js";
import type { Outcome, Playbook, Proposal, Wave } from "./types.js";

function confidenceFromCount(n: number): Proposal["confidence"] {
  if (n >= 3) return "high";
  if (n === 2) return "medium";
  return "low";
}

async function emitProposal(
  root: string,
  p: Omit<Proposal, "schema_version" | "status" | "created_at"> & {
    proposal_id: string;
  },
): Promise<string | null> {
  const existing = readProposal(root, p.proposal_id);
  if (existing) return null;
  const full: Proposal = {
    schema_version: 1,
    status: "proposed",
    created_at: new Date().toISOString(),
    ...p,
  };
  await writeProposal(root, full);
  return full.proposal_id;
}

export async function runProposalRules(
  root: string,
  wave: Wave,
  waveOutcomes: Outcome[],
): Promise<string[]> {
  const ids: string[] = [];
  const allOutcomes = listOutcomes(root);
  const closedWaves = listWaves(root)
    .filter((w) => w.status === "closed" || w.status === "aborted")
    .sort((a, b) =>
      (a.closed_at ?? a.opened_at).localeCompare(b.closed_at ?? b.opened_at),
    );
  const window = closedWaves.slice(-3);
  const windowOutcomes = allOutcomes.filter((o) =>
    window.some((w) => w.wave_id === o.wave_id),
  );

  // R_REPEAT_FAIL
  const classCounts: Record<string, number> = {};
  for (const o of windowOutcomes) {
    if (o.failure_class && o.gate_result === "failed") {
      classCounts[o.failure_class] = (classCounts[o.failure_class] ?? 0) + 1;
    }
  }
  for (const [fc, n] of Object.entries(classCounts)) {
    if (n < 2) continue;
    const id = proposalId("R_REPEAT_FAIL", fc, wave.wave_id);
    const emitted = await emitProposal(root, {
      proposal_id: id,
      kind: "recovery",
      title: `Repeat failure_class=${fc}`,
      body: `failure_class "${fc}" appeared ${n} times in recent waves. Prefer recovery playbook adjustments before full re-decomposition.`,
      evidence_refs: [`wave:${wave.wave_id}`, `failure_class:${fc}`],
      confidence: confidenceFromCount(n),
      source_wave_id: wave.wave_id,
      rule_id: "R_REPEAT_FAIL",
    });
    if (emitted) ids.push(emitted);
  }

  // R_PATH_TOUCH
  const pathFails: Record<string, number> = {};
  for (const o of windowOutcomes) {
    if (o.failure_class !== "path") continue;
    for (const p of o.files_touched ?? o.allowed_paths ?? []) {
      const pref = pathPrefix(p, 2);
      pathFails[pref] = (pathFails[pref] ?? 0) + 1;
    }
  }
  for (const [pref, n] of Object.entries(pathFails)) {
    if (n < 2) continue;
    const id = proposalId("R_PATH_TOUCH", pref, wave.wave_id);
    const emitted = await emitProposal(root, {
      proposal_id: id,
      kind: "path_split",
      title: `Path prefix friction: ${pref}`,
      body: `Path prefix "${pref}" saw ${n} path failures. Tighten allowed_paths or split claims around this prefix.`,
      evidence_refs: [`wave:${wave.wave_id}`, `prefix:${pref}`],
      confidence: confidenceFromCount(n),
      source_wave_id: wave.wave_id,
      rule_id: "R_PATH_TOUCH",
    });
    if (emitted) ids.push(emitted);
  }

  // R_ACCEPT_FLAP
  const acceptCodes = windowOutcomes.filter(
    (o) =>
      o.error_code === "ACCEPTANCE_FAILED" ||
      o.error_code === "ACCEPTANCE_MISSING",
  );
  if (acceptCodes.length >= 2) {
    const id = proposalId("R_ACCEPT_FLAP", "accept", wave.wave_id);
    const emitted = await emitProposal(root, {
      proposal_id: id,
      kind: "recovery",
      title: "Acceptance failures recurring",
      body: "Multiple ACCEPTANCE_* failures. Prefer retry_same_claim and strengthen cold-start acceptance pointers before escalate_contract.",
      evidence_refs: [`wave:${wave.wave_id}`, `count:${acceptCodes.length}`],
      confidence: confidenceFromCount(acceptCodes.length),
      source_wave_id: wave.wave_id,
      rule_id: "R_ACCEPT_FLAP",
    });
    if (emitted) ids.push(emitted);
  }

  // R_OPEN_Q
  const oq = waveOutcomes.filter(
    (o) => o.open_questions && o.open_questions.length > 0,
  );
  if (oq.length >= 1) {
    const id = proposalId("R_OPEN_Q", "oq", wave.wave_id);
    const emitted = await emitProposal(root, {
      proposal_id: id,
      kind: "recovery",
      title: "Open questions present",
      body: "Outcomes include open_questions. Escalate into next L0 non-goals/red-lines or escalate_contract.",
      evidence_refs: oq.map((o) => `claim:${o.claim_id}`),
      confidence: "low",
      source_wave_id: wave.wave_id,
      rule_id: "R_OPEN_Q",
    });
    if (emitted) ids.push(emitted);
  }

  // R_PARALLEL_FRICTION
  const notes = wave.dispatch_log.lease_conflict_notes ?? 0;
  const serialForced =
    Boolean(wave.dispatch_log.serial_reason) &&
    waveOutcomes.some((o) => o.gate_result === "failed");
  if (notes >= 1 || serialForced) {
    const id = proposalId("R_PARALLEL_FRICTION", "pf", wave.wave_id);
    const emitted = await emitProposal(root, {
      proposal_id: id,
      kind: "path_split",
      title: "Parallel friction detected",
      body: `lease_conflict_notes=${notes}. Expand serial groups or merge claims; avoid overlapping path leases.`,
      evidence_refs: [`wave:${wave.wave_id}`, `notes:${notes}`],
      confidence: confidenceFromCount(Math.max(notes, 1)),
      source_wave_id: wave.wave_id,
      rule_id: "R_PARALLEL_FRICTION",
    });
    if (emitted) ids.push(emitted);
  }

  // R_SUCCESS_PATTERN
  const allPassed =
    waveOutcomes.length > 0 &&
    waveOutcomes.every((o) => o.gate_result === "passed") &&
    (wave.dispatch_log.parallel_groups?.length ?? 0) >= 2 &&
    notes === 0;
  if (allPassed) {
    const id = proposalId("R_SUCCESS_PATTERN", "ok", wave.wave_id);
    const emitted = await emitProposal(root, {
      proposal_id: id,
      kind: "decomposition",
      title: "Successful parallel decomposition",
      body: "Wave fully passed with multi-group parallel plan. Consider reusing this decomposition pattern.",
      evidence_refs: [`wave:${wave.wave_id}`],
      confidence: "low",
      source_wave_id: wave.wave_id,
      rule_id: "R_SUCCESS_PATTERN",
    });
    if (emitted) ids.push(emitted);
  }

  return ids;
}

export async function promoteProposal(opts: {
  root: string;
  proposalId: string;
  playbookId?: string;
  promotedBy?: string;
  priority?: number;
}): Promise<Playbook> {
  const pr = readProposal(opts.root, opts.proposalId);
  if (!pr) {
    throw new MetaError(
      "PROPOSAL_NOT_FOUND",
      `proposal ${opts.proposalId} not found`,
    );
  }
  if (pr.status !== "proposed") {
    throw new MetaError(
      "PROPOSAL_NOT_OPEN",
      `proposal status is ${pr.status}`,
    );
  }
  const playbook_id = opts.playbookId ?? `pb_${pr.proposal_id}`;
  const pb: Playbook = {
    schema_version: 1,
    playbook_id,
    status: "active",
    kind: pr.kind,
    title: pr.title,
    body: pr.body,
    source_proposal_id: pr.proposal_id,
    promoted_at: new Date().toISOString(),
    promoted_by: opts.promotedBy ?? "human",
    priority: opts.priority ?? 100,
  };
  await writePlaybook(opts.root, pb);
  await writeProposal(opts.root, {
    ...pr,
    status: "promoted",
    promoted_playbook_id: playbook_id,
  });
  return pb;
}

export async function rejectProposal(opts: {
  root: string;
  proposalId: string;
  reason?: string;
}): Promise<Proposal> {
  const pr = readProposal(opts.root, opts.proposalId);
  if (!pr) {
    throw new MetaError(
      "PROPOSAL_NOT_FOUND",
      `proposal ${opts.proposalId} not found`,
    );
  }
  if (pr.status !== "proposed") {
    throw new MetaError(
      "PROPOSAL_NOT_OPEN",
      `proposal status is ${pr.status}`,
    );
  }
  const updated: Proposal = {
    ...pr,
    status: "rejected",
    rejected_reason: opts.reason,
  };
  await writeProposal(opts.root, updated);
  return updated;
}

export async function retirePlaybook(
  root: string,
  id: string,
): Promise<Playbook> {
  const pb = readPlaybook(root, id);
  if (!pb) {
    throw new MetaError("PLAYBOOK_NOT_FOUND", `playbook ${id} not found`);
  }
  const updated = { ...pb, status: "retired" as const };
  await writePlaybook(root, updated);
  return updated;
}

// silence unused if tree-shaken — keep listProposals available for status
export { listProposals };
