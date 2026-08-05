import { readBrief } from "../board.js";
import { MetaError } from "../errors.js";
import { requireMetaRoot } from "../root.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export function cmdBriefShow(
  g: MetaGlobalOpts,
  opts: { id: string },
): number {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const b = readBrief(root, opts.id);
    if (!b) throw new MetaError("BRIEF_MISSING", `brief ${opts.id}`);
    return printResult(Boolean(g.json), { brief: b });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
