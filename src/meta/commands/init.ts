import { initMeta } from "../init.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export async function cmdInit(
  g: MetaGlobalOpts,
  opts: { force?: boolean; withSkills?: boolean; hosts?: string },
): Promise<number> {
  try {
    const root = resolveRoot(g.root);
    const hosts = (opts.hosts ?? "grok,kimi").split(",").map((s) => s.trim());
    const r = await initMeta({
      root,
      force: opts.force,
      withSkills: opts.withSkills,
      hosts,
    });
    return printResult(Boolean(g.json), {
      root,
      created: r.created,
      message: `initialized .homer-meta at ${root}`,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
