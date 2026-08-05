export type GateResult = "passed" | "failed" | "skipped" | "released";

export type FailureClass =
  | "path"
  | "acceptance"
  | "open_questions"
  | "lease"
  | "budget"
  | "schema"
  | "released"
  | "other";

export type RecoveryAction =
  | "retry_same_claim"
  | "release_reclaim"
  | "local_replan"
  | "escalate_contract"
  | "abort"
  | "none";

export type ProposalKind = "decomposition" | "path_split" | "recovery";

export interface MetaConfig {
  schema_version: 1;
  brief_max_playbooks: number;
  brief_recent_waves: number;
  proposal_ruleset: string;
  path_prefix_depth?: number;
  metrics?: { primary?: string[]; guardrails?: string[] };
  allow_multi_open_waves?: boolean;
  strict_validate_default?: boolean;
}

export interface Outcome {
  schema_version: 1;
  claim_id: string;
  wave_id: string;
  contract_version: string;
  recorded_at: string;
  gate_result: GateResult;
  failure_class?: FailureClass;
  error_code?: string;
  files_touched?: string[];
  open_questions?: string[];
  allowed_paths?: string[];
  owner?: string;
  recovery_action?: RecoveryAction;
  notes?: string;
  source?: "from_homer" | "from_cli_json" | "manual";
}

export interface WaveEvent {
  at: string;
  kind:
    | "lease_conflict"
    | "budget"
    | "claim_exists"
    | "path_overlap_warn"
    | "other";
  error_code?: string;
  paths?: string[];
  note?: string;
}

export interface DispatchLog {
  decomposition_summary: string;
  parallel_groups: string[][];
  serial_reason?: string;
  path_split_notes?: string;
  d5_default_recovery?: RecoveryAction;
  lease_conflict_notes?: number;
}

export interface Wave {
  schema_version: 1;
  wave_id: string;
  status: "open" | "closed" | "aborted";
  opened_at: string;
  closed_at?: string;
  contract_version: string;
  brief_id: string;
  brief_hash: string;
  planned_claims: string[];
  dispatch_log: DispatchLog;
  owner?: string;
  events?: WaveEvent[];
}

export interface Brief {
  schema_version: 1;
  brief_id: string;
  created_at: string;
  brief_hash: string;
  wave_hint?: string;
  d1_decomposition_hints: string[];
  d2_path_split_hints: string[];
  d5_recovery_hints: string[];
  playbooks_applied: { id: string; title: string; score?: number }[];
  stats_snapshot: Record<string, unknown>;
  recent_waves: Record<string, unknown>[];
  raw_refs?: string[];
}

export interface Proposal {
  schema_version: 1;
  proposal_id: string;
  status: "proposed" | "promoted" | "rejected";
  kind: ProposalKind;
  title: string;
  body: string;
  evidence_refs: string[];
  confidence: "low" | "medium" | "high";
  created_at: string;
  source_wave_id: string;
  rule_id: string;
  promoted_playbook_id?: string;
  rejected_reason?: string;
}

export interface Playbook {
  schema_version: 1;
  playbook_id: string;
  status: "active" | "retired";
  kind: ProposalKind;
  title: string;
  body: string;
  source_proposal_id?: string;
  promoted_at: string;
  promoted_by: string;
  priority: number;
  tags?: string[];
}

export interface WaveReport {
  schema_version: 1;
  wave_id: string;
  generated_at: string;
  m1_repeat_failure: {
    by_class: Record<string, number>;
    repeat_rate: number | null;
    window_waves?: number;
  };
  m2_parallel_friction: {
    count: number;
    serial_forced?: boolean;
  };
  m3_recovery: {
    by_action: Record<string, number>;
    escalations: number;
    retry_ratio: number | null;
  };
  guard_m4_brief: {
    ok: boolean;
    brief_id: string;
    brief_hash: string;
    playbooks_applied?: string[];
  };
  guard_m5_proposals: {
    proposal_count: number;
    proposal_ids?: string[];
  };
  claims: {
    claim_id: string;
    gate_result: GateResult;
    failure_class?: string;
    recovery_action?: string;
    error_code?: string;
  }[];
  events_summary?: Record<string, number>;
  proposal_ids?: string[];
}

export interface StatsGlobal {
  schema_version: 1;
  updated_at: string;
  waves_closed: number;
  outcomes_total: number;
  gate_passed: number;
  gate_failed: number;
  promoted_playbooks: number;
  proposals_total: number;
  proposals_promoted: number;
  proposals_rejected: number;
  lease_conflicts_total?: number;
}
