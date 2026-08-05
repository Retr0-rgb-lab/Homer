import { promoteProposal, rejectProposal } from "../proposals.js";
import { requireMetaRoot } from "../root.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export async function cmdPromote(
  g: MetaGlobalOpts,
  opts: {
    proposal: string;
    playbookId?: string;
    promotedBy?: string;
    priority?: string;
  },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const pb = await promoteProposal({
      root,
      proposalId: opts.proposal,
      playbookId: opts.playbookId,
      promotedBy: opts.promotedBy,
      priority: Number(opts.priority ?? 100),
    });
    return printResult(Boolean(g.json), {
      playbook: pb,
      message: `promoted ${pb.playbook_id}`,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}

export async function cmdReject(
  g: MetaGlobalOpts,
  opts: { proposal: string; reason?: string },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const pr = await rejectProposal({
      root,
      proposalId: opts.proposal,
      reason: opts.reason,
    });
    return printResult(Boolean(g.json), {
      proposal: pr,
      message: `rejected ${pr.proposal_id}`,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
