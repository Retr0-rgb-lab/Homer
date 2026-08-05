import { releaseClaim } from "../claim.js";
import type { GlobalOpts } from "./context.js";
import { emitOk, requireRepoRoot } from "./context.js";
import { UsageError } from "./claim.js";

export async function cmdRelease(
  g: GlobalOpts,
  claimId: string | undefined,
  opts: { status?: string },
): Promise<void> {
  if (!claimId) {
    throw new UsageError("release requires <claim-id>");
  }
  const root = requireRepoRoot(g);

  let status: "released" | "failed" | undefined;
  if (opts.status !== undefined) {
    if (opts.status !== "released" && opts.status !== "failed") {
      throw new UsageError("--status must be released|failed");
    }
    status = opts.status;
  }

  const claim = await releaseClaim({ root, id: claimId, status });
  emitOk(g, `OK release id=${claim.id} status=${claim.status}`, {
    id: claim.id,
    status: claim.status,
  });
}
