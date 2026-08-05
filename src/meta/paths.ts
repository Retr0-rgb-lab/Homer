import { join } from "node:path";

export function metaDir(root: string): string {
  return join(root, ".homer-meta");
}

export function metaConfigPath(root: string): string {
  return join(metaDir(root), "config.json");
}

export function outcomesDir(root: string): string {
  return join(metaDir(root), "outcomes");
}

export function outcomePath(root: string, claimId: string): string {
  return join(outcomesDir(root), `${claimId}.json`);
}

export function wavesDir(root: string): string {
  return join(metaDir(root), "waves");
}

export function wavePath(root: string, waveId: string): string {
  return join(wavesDir(root), `${waveId}.json`);
}

export function waveReportPath(root: string, waveId: string): string {
  return join(wavesDir(root), `${waveId}.report.json`);
}

export function briefsDir(root: string): string {
  return join(metaDir(root), "briefs");
}

export function briefPath(root: string, briefId: string): string {
  return join(briefsDir(root), `${briefId}.json`);
}

export function briefMdPath(root: string, briefId: string): string {
  return join(briefsDir(root), `${briefId}.md`);
}

export function statsDir(root: string): string {
  return join(metaDir(root), "stats");
}

export function statsGlobalPath(root: string): string {
  return join(statsDir(root), "global.json");
}

export function statsByErrorPath(root: string): string {
  return join(statsDir(root), "by_error_code.json");
}

export function statsByPrefixPath(root: string): string {
  return join(statsDir(root), "by_path_prefix.json");
}

export function proposalsDir(root: string): string {
  return join(metaDir(root), "proposals");
}

export function proposalPath(root: string, id: string): string {
  return join(proposalsDir(root), `${id}.json`);
}

export function playbooksDir(root: string): string {
  return join(metaDir(root), "playbooks");
}

export function playbookPath(root: string, id: string): string {
  return join(playbooksDir(root), `${id}.json`);
}

export function homerDir(root: string): string {
  return join(root, ".homer");
}

export function homerClaimPath(root: string, claimId: string): string {
  return join(homerDir(root), "claims", `${claimId}.json`);
}

export function homerReturnPath(root: string, claimId: string): string {
  return join(homerDir(root), "evidence", claimId, "return.json");
}

export function homerCurrentPath(root: string): string {
  return join(homerDir(root), "contracts", "current.json");
}
