import { listPlaybooks } from "../board.js";
import { retirePlaybook } from "../proposals.js";
import { requireMetaRoot } from "../root.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export function cmdPlaybookList(g: MetaGlobalOpts): number {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    return printResult(Boolean(g.json), { playbooks: listPlaybooks(root) });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}

export async function cmdPlaybookRetire(
  g: MetaGlobalOpts,
  opts: { id: string },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const pb = await retirePlaybook(root, opts.id);
    return printResult(Boolean(g.json), { playbook: pb });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
