import { recordOutcome } from "../outcome.js";
import { requireMetaRoot } from "../root.js";
import type { GateResult, RecoveryAction } from "../types.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export async function cmdRecordOutcome(
  g: MetaGlobalOpts,
  opts: {
    claim: string;
    wave: string;
    gateResult?: string;
    errorCode?: string;
    failureClass?: string;
    recoveryAction?: string;
    fromHomer?: boolean;
    fromCliJson?: string;
  },
): Promise<number> {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    const outcome = await recordOutcome({
      root,
      claimId: opts.claim,
      waveId: opts.wave,
      gateResult: opts.gateResult as GateResult | undefined,
      errorCode: opts.errorCode,
      failureClass: opts.failureClass as never,
      recoveryAction: opts.recoveryAction as RecoveryAction | undefined,
      fromHomer: opts.fromHomer !== false,
      fromCliJson: opts.fromCliJson,
    });
    return printResult(Boolean(g.json), {
      outcome,
      message: `recorded ${outcome.claim_id}`,
    });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
