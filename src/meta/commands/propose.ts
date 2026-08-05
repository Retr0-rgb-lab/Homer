import { listOutcomes, readWave } from "../board.js";
import { MetaError } from "../errors.js";
import { runProposalRules } from "../proposals.js";
import { requireMetaRoot } from "../root.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export async function cmdPropose(
  g: MetaGlobalOpts,
  opts: { wave: string },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const w = readWave(root, opts.wave);
    if (!w) throw new MetaError("WAVE_NOT_FOUND", opts.wave);
    const outcomes = listOutcomes(root).filter((o) => o.wave_id === opts.wave);
    const ids = await runProposalRules(root, w, outcomes);
    return printResult(Boolean(g.json), { proposal_ids: ids });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
