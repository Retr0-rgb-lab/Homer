import { freeze } from "../freeze.js";
import { getVersion } from "../version.js";
import type { GlobalOpts } from "./context.js";
import { emitOk, requireRepoRoot } from "./context.js";

export async function cmdFreeze(
  g: GlobalOpts,
  opts: { draft?: string; approvedBy?: string },
): Promise<void> {
  const root = requireRepoRoot(g);
  const result = await freeze({
    root,
    draftDir: opts.draft,
    approvedBy: opts.approvedBy,
    toolVersion: `homer ${getVersion()}`,
  });
  emitOk(g, `OK freeze version=${result.version}`, {
    version: result.version,
  });
}
