import { recordEvent } from "../events.js";
import { requireMetaRoot } from "../root.js";
import type { WaveEvent } from "../types.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export async function cmdRecordEvent(
  g: MetaGlobalOpts,
  opts: {
    wave: string;
    kind: string;
    errorCode?: string;
    paths?: string;
    note?: string;
    fromCliJson?: string;
  },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const event = await recordEvent({
      root,
      waveId: opts.wave,
      kind: opts.kind as WaveEvent["kind"],
      errorCode: opts.errorCode,
      paths: opts.paths?.split(",").map((s) => s.trim()).filter(Boolean),
      note: opts.note,
      fromCliJson: opts.fromCliJson,
    });
    return printResult(Boolean(g.json), { event, message: "event recorded" });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
