import { getMetaVersion } from "../version.js";
import { printResult, type MetaGlobalOpts } from "./context.js";

export function cmdVersion(g: MetaGlobalOpts): number {
  return printResult(Boolean(g.json), {
    version: getMetaVersion(),
    message: getMetaVersion(),
  });
}
