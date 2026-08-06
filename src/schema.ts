import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020Import from "ajv/dist/2020.js";
import addFormatsImport from "ajv-formats";
import { HomerError, type ErrorCode } from "./errors.js";
import type {
  Claim,
  ColdStart,
  CurrentPointer,
  L1,
  ReturnPacket,
} from "./types.js";

/** Minimal Ajv surface used by Homer (avoids brittle default-export typing). */
interface AjvLike {
  compile(schema: object): ((data: unknown) => boolean) & { errors?: unknown };
  errorsText(errors: unknown, options?: object): string;
}

type AjvConstructor = new (options?: object) => AjvLike;

function resolveDefault<T>(mod: T | { default: T }): T {
  if (mod && typeof mod === "object" && "default" in mod && (mod as { default: T }).default) {
    return (mod as { default: T }).default;
  }
  return mod as T;
}

const AjvCtor = resolveDefault(Ajv2020Import as unknown as AjvConstructor | { default: AjvConstructor });
const addFormats = resolveDefault(
  addFormatsImport as unknown as ((ajv: AjvLike) => void) | { default: (ajv: AjvLike) => void },
);

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadSchema(name: string): object {
  const candidates = [
    join(__dirname, "..", "schemas", name),
    join(__dirname, "..", "docs", "specs", "schemas", name),
  ];
  for (const c of candidates) {
    try {
      return JSON.parse(readFileSync(c, "utf8")) as object;
    } catch {
      /* try next */
    }
  }
  throw new Error(`schema not found: ${name}`);
}

const ajv = new AjvCtor({ allErrors: true, strict: false });
addFormats(ajv);

/** Ajv error-ish shape used for fix hints (avoid hard dependency on Ajv types). */
interface AjvErrorLike {
  instancePath?: string;
  schemaPath?: string;
  keyword?: string;
  message?: string;
  params?: Record<string, unknown>;
}

/**
 * Append short fix hints for common return.json mistakes (agents hand-writing evidence).
 */
export function schemaFixHints(errors: unknown): string[] {
  if (!Array.isArray(errors)) return [];
  const hints = new Set<string>();
  for (const raw of errors) {
    const e = raw as AjvErrorLike;
    const path = e.instancePath || "(root)";
    const kw = e.keyword || "";
    const msg = e.message || "";
    const missing = e.params?.missingProperty;
    const additional = e.params?.additionalProperty;

    if (kw === "required" && missing === "decisions") {
      hints.add(`${path}: add "decisions": [] (required even when empty)`);
    } else if (kw === "required" && missing === "open_questions") {
      hints.add(`${path}: add "open_questions": [] (required even when empty)`);
    } else if (kw === "required" && missing === "logged_at") {
      hints.add(`${path}: add "logged_at" ISO-8601 string on each command`);
    } else if (kw === "required" && typeof missing === "string") {
      hints.add(`${path}: missing required property "${missing}"`);
    } else if (kw === "additionalProperties" && typeof additional === "string") {
      hints.add(
        `${path}: remove extra property "${additional}" (only schema fields allowed; put logs in stdout/stderr or a sibling file)`,
      );
    } else if (
      kw === "type" &&
      path.includes("exit_code") &&
      /integer/i.test(msg)
    ) {
      hints.add(
        `${path}: exit_code must be integer (use 0 not "0")`,
      );
    } else if (kw === "type" && path.includes("schema_version")) {
      hints.add(`${path}: schema_version must be integer 1 (not string "1")`);
    } else if (kw === "pattern" && path.includes("contract_version")) {
      hints.add(
        `${path}: contract_version must match ^v[0-9]{3,}$ (e.g. v001, not v1)`,
      );
    } else if (kw === "type" && path.endsWith("/evidence") && /object/i.test(msg)) {
      hints.add(
        `${path}: evidence must be object { "commands": [...] }, not a bare array`,
      );
    } else if (kw === "const" && path.includes("schema_version")) {
      hints.add(`${path}: schema_version must be const 1`);
    }
  }
  return [...hints];
}

function formatSchemaMessage(base: string, errors: unknown): string {
  const hints = schemaFixHints(errors);
  if (hints.length === 0) return base;
  return `${base} | hint: ${hints.join("; ")}`;
}

function makeValidator<T>(
  file: string,
  code: ErrorCode = "SCHEMA_INVALID",
): (data: unknown) => T {
  const validate = ajv.compile(loadSchema(file));
  return (data: unknown): T => {
    if (!validate(data)) {
      const base = ajv.errorsText(validate.errors);
      throw new HomerError(
        code,
        formatSchemaMessage(base, validate.errors),
        validate.errors,
      );
    }
    return data as T;
  };
}

export const validateL1 = makeValidator<L1>("l1.schema.json", "L1_INVALID");
export const validateClaim = makeValidator<Claim>("claim.schema.json");
export const validateReturn = makeValidator<ReturnPacket>("return.schema.json");
export const validateCurrent = makeValidator<CurrentPointer>(
  "current.schema.json",
);
export const validateColdStart = makeValidator<ColdStart>(
  "cold-start.schema.json",
);
