import {
  listPlaybooks,
  listProposals,
  listWaves,
  readHomerCurrent,
  readStatsGlobal,
} from "../board.js";
import { requireMetaRoot } from "../root.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export function cmdStatus(g: MetaGlobalOpts): number {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const waves = listWaves(root);
    const open = waves.filter((w) => w.status === "open");
    const props = listProposals(root);
    const pbs = listPlaybooks(root);
    const stats = readStatsGlobal(root);
    const current = readHomerCurrent(root);
    return printResult(Boolean(g.json), {
      root,
      open_waves: open.map((w) => w.wave_id),
      proposals: {
        proposed: props.filter((p) => p.status === "proposed").length,
        promoted: props.filter((p) => p.status === "promoted").length,
        rejected: props.filter((p) => p.status === "rejected").length,
      },
      playbooks_active: pbs.filter((p) => p.status === "active").length,
      stats,
      homer_current: current?.version ?? null,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
