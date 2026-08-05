import { existsSync, readFileSync } from "node:fs";
import {
  claimPath,
  evidenceReturnPath,
  readCurrent,
  readL1,
} from "../board.js";
import { HomerError } from "../errors.js";
import { validateClaim, validateReturn } from "../schema.js";
import { validateAll } from "../validate.js";
import type { GlobalOpts } from "./context.js";
import { emitOk, requireRepoRoot } from "./context.js";

export async function cmdValidate(
  g: GlobalOpts,
  opts: {
    all?: boolean;
    contract?: boolean;
    claim?: string;
    evidence?: string;
  },
): Promise<void> {
  const root = requireRepoRoot(g);

  const targeted =
    opts.contract === true ||
    typeof opts.claim === "string" ||
    typeof opts.evidence === "string";
  const runAll = opts.all === true || !targeted;

  const errors: string[] = [];

  if (runAll) {
    const result = validateAll(root);
    if (!result.ok) errors.push(...result.errors);
  } else {
    if (opts.contract) {
      const current = readCurrent(root);
      if (!current) {
        errors.push("UNFROZEN: missing contracts/current.json");
      } else {
        try {
          readL1(root, current.version);
        } catch (e) {
          errors.push(
            `contract: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
    }
    if (opts.claim) {
      const path = claimPath(root, opts.claim);
      if (!existsSync(path)) {
        errors.push(`claim not found: ${opts.claim}`);
      } else {
        try {
          const raw = JSON.parse(readFileSync(path, "utf8")) as Record<
            string,
            unknown
          >;
          const forSchema = { ...raw };
          delete forSchema.release_reason;
          validateClaim(forSchema);
        } catch (e) {
          errors.push(
            `claim ${opts.claim}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
    }
    if (opts.evidence) {
      const path = evidenceReturnPath(root, opts.evidence);
      if (!existsSync(path)) {
        errors.push(`evidence not found: ${opts.evidence}`);
      } else {
        try {
          const raw = JSON.parse(readFileSync(path, "utf8"));
          validateReturn(raw);
        } catch (e) {
          errors.push(
            `evidence ${opts.evidence}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    const summary =
      errors.length > 1
        ? `${errors[0]} (+${errors.length - 1} more)`
        : errors[0]!;
    throw new HomerError("SCHEMA_INVALID", summary, { errors });
  }

  emitOk(g, "OK validate", { errors: [] });
}
