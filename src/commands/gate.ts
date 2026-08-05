import { gateClaim } from "../gate.js";
import type { GlobalOpts } from "./context.js";
import { emitOk, requireRepoRoot } from "./context.js";
import { UsageError } from "./claim.js";

export async function cmdGate(
  g: GlobalOpts,
  opts: { claim?: string; allowOpenQuestions?: boolean },
): Promise<void> {
  if (!opts.claim) {
    throw new UsageError("gate requires --claim <id>");
  }
  const root = requireRepoRoot(g);
  const result = await gateClaim({
    root,
    claimId: opts.claim,
    allowOpenQuestions: opts.allowOpenQuestions,
  });
  emitOk(g, `OK gate claim=${result.claim.id}`, {
    id: result.claim.id,
    status: result.claim.status,
  });
}
