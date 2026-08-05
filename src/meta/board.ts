import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { atomicWriteJson } from "../fsutil.js";
import { MetaError } from "./errors.js";
import {
  briefPath,
  homerClaimPath,
  homerCurrentPath,
  homerReturnPath,
  metaConfigPath,
  outcomePath,
  outcomesDir,
  playbookPath,
  playbooksDir,
  proposalPath,
  proposalsDir,
  statsByErrorPath,
  statsByPrefixPath,
  statsGlobalPath,
  wavePath,
  waveReportPath,
  wavesDir,
} from "./paths.js";
import {
  validateBrief,
  validateMetaConfig,
  validateOutcome,
  validatePlaybook,
  validateProposal,
  validateWave,
  validateWaveReport,
} from "./schema.js";
import type {
  Brief,
  MetaConfig,
  Outcome,
  Playbook,
  Proposal,
  StatsGlobal,
  Wave,
  WaveReport,
} from "./types.js";

export function readJsonFile(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function readConfig(root: string): MetaConfig {
  const p = metaConfigPath(root);
  if (!existsSync(p)) {
    throw new MetaError("NOT_INITIALIZED", "missing .homer-meta/config.json");
  }
  return validateMetaConfig(readJsonFile(p));
}

export async function writeConfig(
  root: string,
  cfg: MetaConfig,
): Promise<void> {
  validateMetaConfig(cfg);
  await atomicWriteJson(metaConfigPath(root), cfg);
}

export function readHomerCurrent(
  root: string,
): { version: string } | null {
  const p = homerCurrentPath(root);
  if (!existsSync(p)) return null;
  const raw = readJsonFile(p) as { version?: string };
  if (!raw.version) return null;
  return { version: raw.version };
}

export function readHomerClaim(
  root: string,
  claimId: string,
): Record<string, unknown> | null {
  const p = homerClaimPath(root, claimId);
  if (!existsSync(p)) return null;
  return readJsonFile(p) as Record<string, unknown>;
}

export function readHomerReturn(
  root: string,
  claimId: string,
): Record<string, unknown> | null {
  const p = homerReturnPath(root, claimId);
  if (!existsSync(p)) return null;
  return readJsonFile(p) as Record<string, unknown>;
}

export function readOutcome(root: string, claimId: string): Outcome | null {
  const p = outcomePath(root, claimId);
  if (!existsSync(p)) return null;
  return validateOutcome(readJsonFile(p));
}

export async function writeOutcome(
  root: string,
  outcome: Outcome,
): Promise<void> {
  validateOutcome(outcome);
  await atomicWriteJson(outcomePath(root, outcome.claim_id), outcome);
}

export function listOutcomes(root: string): Outcome[] {
  const dir = outcomesDir(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => validateOutcome(readJsonFile(join(dir, f))));
}

export function readWave(root: string, waveId: string): Wave | null {
  const p = wavePath(root, waveId);
  if (!existsSync(p)) return null;
  return validateWave(readJsonFile(p));
}

export async function writeWave(root: string, wave: Wave): Promise<void> {
  validateWave(wave);
  await atomicWriteJson(wavePath(root, wave.wave_id), wave);
}

export function listWaves(root: string): Wave[] {
  const dir = wavesDir(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json") && !f.endsWith(".report.json"))
    .map((f) => validateWave(readJsonFile(join(dir, f))));
}

export async function writeWaveReport(
  root: string,
  report: WaveReport,
): Promise<void> {
  validateWaveReport(report);
  await atomicWriteJson(waveReportPath(root, report.wave_id), report);
}

export function readWaveReport(
  root: string,
  waveId: string,
): WaveReport | null {
  const p = waveReportPath(root, waveId);
  if (!existsSync(p)) return null;
  return validateWaveReport(readJsonFile(p));
}

export function readBrief(root: string, briefId: string): Brief | null {
  const p = briefPath(root, briefId);
  if (!existsSync(p)) return null;
  return validateBrief(readJsonFile(p));
}

export async function writeBrief(root: string, brief: Brief): Promise<void> {
  validateBrief(brief);
  await atomicWriteJson(briefPath(root, brief.brief_id), brief);
}

export function listPlaybooks(root: string): Playbook[] {
  const dir = playbooksDir(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => validatePlaybook(readJsonFile(join(dir, f))));
}

export async function writePlaybook(
  root: string,
  pb: Playbook,
): Promise<void> {
  validatePlaybook(pb);
  await atomicWriteJson(playbookPath(root, pb.playbook_id), pb);
}

export function readPlaybook(root: string, id: string): Playbook | null {
  const p = playbookPath(root, id);
  if (!existsSync(p)) return null;
  return validatePlaybook(readJsonFile(p));
}

export function listProposals(root: string): Proposal[] {
  const dir = proposalsDir(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => validateProposal(readJsonFile(join(dir, f))));
}

export function readProposal(root: string, id: string): Proposal | null {
  const p = proposalPath(root, id);
  if (!existsSync(p)) return null;
  return validateProposal(readJsonFile(p));
}

export async function writeProposal(
  root: string,
  pr: Proposal,
): Promise<void> {
  validateProposal(pr);
  await atomicWriteJson(proposalPath(root, pr.proposal_id), pr);
}

export async function writeStatsGlobal(
  root: string,
  stats: StatsGlobal,
): Promise<void> {
  await atomicWriteJson(statsGlobalPath(root), stats);
}

export function readStatsGlobal(root: string): StatsGlobal | null {
  const p = statsGlobalPath(root);
  if (!existsSync(p)) return null;
  return readJsonFile(p) as StatsGlobal;
}

export async function writeStatsByError(
  root: string,
  data: { schema_version: 1; counts: Record<string, number> },
): Promise<void> {
  await atomicWriteJson(statsByErrorPath(root), data);
}

export async function writeStatsByPrefix(
  root: string,
  data: {
    schema_version: 1;
    prefixes: Record<
      string,
      { path_failures: number; lease_conflicts_noted: number; claims: number }
    >;
  },
): Promise<void> {
  await atomicWriteJson(statsByPrefixPath(root), data);
}

export function readStatsByError(
  root: string,
): { counts: Record<string, number> } | null {
  const p = statsByErrorPath(root);
  if (!existsSync(p)) return null;
  return readJsonFile(p) as { counts: Record<string, number> };
}

export function readStatsByPrefix(root: string): {
  prefixes: Record<
    string,
    { path_failures: number; lease_conflicts_noted: number; claims: number }
  >;
} | null {
  const p = statsByPrefixPath(root);
  if (!existsSync(p)) return null;
  return readJsonFile(p) as {
    prefixes: Record<
      string,
      { path_failures: number; lease_conflicts_noted: number; claims: number }
    >;
  };
}
