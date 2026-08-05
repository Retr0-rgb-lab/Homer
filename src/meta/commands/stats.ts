import { readStatsGlobal } from "../board.js";
import { requireMetaRoot } from "../root.js";
import { rebuildStats } from "../stats.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export function cmdStatsShow(g: MetaGlobalOpts): number {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    return printResult(Boolean(g.json), { stats: readStatsGlobal(root) });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}

export async function cmdStatsRebuild(g: MetaGlobalOpts): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const s = await rebuildStats(root);
    return printResult(Boolean(g.json), { stats: s, message: "rebuilt" });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
