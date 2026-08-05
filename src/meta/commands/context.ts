import { resolve } from "node:path";
import { MetaError } from "../errors.js";
import { findMetaRepoRoot } from "../root.js";

export interface MetaGlobalOpts {
  root?: string;
  json?: boolean;
}

export function printResult(
  json: boolean,
  payload: Record<string, unknown>,
  code = 0,
): number {
  if (json) {
    process.stdout.write(JSON.stringify({ ok: code === 0, ...payload }) + "\n");
  } else if (payload.message) {
    process.stdout.write(String(payload.message) + "\n");
  } else {
    process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
  }
  return code;
}

export function handleError(err: unknown, json: boolean): number {
  if (err instanceof MetaError) {
    if (json) {
      process.stdout.write(
        JSON.stringify({
          ok: false,
          code: err.code,
          message: err.message,
          details: err.details,
        }) + "\n",
      );
    } else {
      process.stderr.write(`error: ${err.code}: ${err.message}\n`);
    }
    return err.exitCode;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (json) {
    process.stdout.write(
      JSON.stringify({ ok: false, code: "GENERIC", message: msg }) + "\n",
    );
  } else {
    process.stderr.write(`error: ${msg}\n`);
  }
  return 1;
}

export function resolveRoot(rootFlag: string | undefined): string {
  if (rootFlag) return resolve(rootFlag);
  const found = findMetaRepoRoot(process.cwd());
  return found ?? process.cwd();
}
