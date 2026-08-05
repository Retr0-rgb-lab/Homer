import { initProject, type InitHost } from "../init.js";
import type { GlobalOpts } from "./context.js";
import { emitOk, resolveInitRoot } from "./context.js";
import { UsageError } from "./claim.js";

const HOSTS: InitHost[] = ["grok", "kimi", "agents"];

export async function cmdInit(
  g: GlobalOpts,
  opts: { hosts?: string; force?: boolean },
): Promise<void> {
  const root = resolveInitRoot(g);
  let hosts: InitHost[] | undefined;

  if (opts.hosts) {
    const parts = opts.hosts
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    hosts = [];
    for (const p of parts) {
      if (!HOSTS.includes(p as InitHost)) {
        throw new UsageError(
          `unknown host "${p}"; expected one of: ${HOSTS.join(", ")}`,
        );
      }
      hosts.push(p as InitHost);
    }
  }

  const result = await initProject({
    root,
    hosts,
    force: opts.force,
  });

  emitOk(g, `OK init root=${root} created=${result.created.length}`, {
    root,
    created: result.created,
  });
}
