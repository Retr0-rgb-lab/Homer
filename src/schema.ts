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

function makeValidator<T>(
  file: string,
  code: ErrorCode = "SCHEMA_INVALID",
): (data: unknown) => T {
  const validate = ajv.compile(loadSchema(file));
  return (data: unknown): T => {
    if (!validate(data)) {
      throw new HomerError(code, ajv.errorsText(validate.errors), validate.errors);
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
