import { getVersion } from "../version.js";
import type { GlobalOpts } from "./context.js";
import { emitOk } from "./context.js";

export async function cmdVersion(g: GlobalOpts): Promise<void> {
  const version = getVersion();
  emitOk(g, version, { version });
}
