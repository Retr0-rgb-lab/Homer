import { readWave, readWaveReport } from "../board.js";
import { MetaError } from "../errors.js";
import { requireMetaRoot } from "../root.js";
import { closeWave, openWave, setWaveClaims } from "../wave.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export async function cmdWaveOpen(
  g: MetaGlobalOpts,
  opts: {
    id: string;
    briefId: string;
    claims?: string;
    decomposition?: string;
    parallel?: string;
    serialReason?: string;
  },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    let parallel_groups: string[][] = [];
    if (opts.parallel) {
      parallel_groups = JSON.parse(opts.parallel) as string[][];
    }
    const w = await openWave({
      root,
      waveId: opts.id,
      briefId: opts.briefId,
      claims: opts.claims?.split(",").map((s) => s.trim()).filter(Boolean),
      dispatchLog: {
        decomposition_summary: opts.decomposition ?? "",
        parallel_groups,
        serial_reason: opts.serialReason,
      },
    });
    return printResult(Boolean(g.json), {
      wave_id: w.wave_id,
      brief_hash: w.brief_hash,
      message: `opened ${w.wave_id}`,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}

export async function cmdWaveClose(
  g: MetaGlobalOpts,
  opts: { id: string; abort?: boolean },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const r = await closeWave({
      root,
      waveId: opts.id,
      abort: opts.abort,
    });
    return printResult(Boolean(g.json), {
      wave_id: r.wave.wave_id,
      status: r.wave.status,
      proposal_ids: r.proposalIds,
      report: r.report,
      message: `closed ${r.wave.wave_id}`,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}

export function cmdWaveShow(
  g: MetaGlobalOpts,
  opts: { id: string },
): number {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const w = readWave(root, opts.id);
    if (!w) throw new MetaError("WAVE_NOT_FOUND", `wave ${opts.id}`);
    const report = readWaveReport(root, opts.id);
    return printResult(Boolean(g.json), { wave: w, report });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}

export async function cmdWaveSetClaims(
  g: MetaGlobalOpts,
  opts: { id: string; claims: string; merge?: boolean },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const w = await setWaveClaims({
      root,
      waveId: opts.id,
      claims: opts.claims.split(",").map((s) => s.trim()).filter(Boolean),
      merge: opts.merge,
    });
    return printResult(Boolean(g.json), {
      wave_id: w.wave_id,
      planned_claims: w.planned_claims,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
