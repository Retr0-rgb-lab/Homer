import { prepareBrief } from "../brief.js";
import { requireMetaRoot } from "../root.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export async function cmdPrepare(
  g: MetaGlobalOpts,
  opts: { waveHint?: string; id?: string },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const brief = await prepareBrief({
      root,
      briefId: opts.id,
      waveHint: opts.waveHint,
    });
    return printResult(Boolean(g.json), {
      brief_id: brief.brief_id,
      brief_hash: brief.brief_hash,
      message: `${brief.brief_id} ${brief.brief_hash}`,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
