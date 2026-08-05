import { MetaError } from "../errors.js";
import { requireMetaRoot } from "../root.js";
import { assertValidate, validateMeta } from "../validate.js";
import {
  handleError,
  printResult,
  resolveRoot,
  type MetaGlobalOpts,
} from "./context.js";

export function cmdValidate(
  g: MetaGlobalOpts,
  opts: { wave?: string; strict?: boolean },
): number {
  try {
    const root = requireMetaRoot(resolveRoot(g.root));
    if (opts.strict) {
      const issues = assertValidate(root, {
        waveId: opts.wave,
        strict: true,
      });
      return printResult(Boolean(g.json), { issues, message: "ok" });
    }
    const issues = validateMeta(root, {
      waveId: opts.wave,
      strict: false,
    });
    const errors = issues.filter((i) => i.level === "error");
    if (errors.length) {
      throw new MetaError(
        "VALIDATE_FAILED",
        errors.map((e) => e.message).join("; "),
        issues,
      );
    }
    return printResult(Boolean(g.json), { issues, message: "ok" });
  } catch (e) {
    return handleError(e, Boolean(g.json));
  }
}
