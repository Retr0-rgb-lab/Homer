import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020Import from "ajv/dist/2020.js";
import addFormatsImport from "ajv-formats";
import { MetaError } from "./errors.js";
import type {
  Brief,
  MetaConfig,
  Outcome,
  Playbook,
  Proposal,
  Wave,
  WaveReport,
} from "./types.js";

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

const AjvCtor = resolveDefault(
  Ajv2020Import as unknown as AjvConstructor | { default: AjvConstructor },
);
const addFormats = resolveDefault(
  addFormatsImport as unknown as
    | ((ajv: AjvLike) => void)
    | { default: (ajv: AjvLike) => void },
);

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadSchema(name: string): object {
  const candidates = [
    join(__dirname, "..", "..", "schemas", "meta", name),
    join(__dirname, "..", "..", "docs", "specs", "meta", "schemas", name),
  ];
  for (const c of candidates) {
    try {
      return JSON.parse(readFileSync(c, "utf8")) as object;
    } catch {
      /* next */
    }
  }
  throw new Error(`meta schema not found: ${name}`);
}

const ajv = new AjvCtor({ allErrors: true, strict: false });
addFormats(ajv);

function makeValidator<T>(file: string): (data: unknown) => T {
  const validate = ajv.compile(loadSchema(file));
  return (data: unknown): T => {
    if (!validate(data)) {
      throw new MetaError(
        "SCHEMA_INVALID",
        ajv.errorsText(validate.errors),
        validate.errors,
      );
    }
    return data as T;
  };
}

export const validateMetaConfig = makeValidator<MetaConfig>("config.schema.json");
export const validateOutcome = makeValidator<Outcome>("outcome.schema.json");
export const validateWave = makeValidator<Wave>("wave.schema.json");
export const validateBrief = makeValidator<Brief>("brief.schema.json");
export const validateProposal = makeValidator<Proposal>("proposal.schema.json");
export const validatePlaybook = makeValidator<Playbook>("playbook.schema.json");
export const validateWaveReport = makeValidator<WaveReport>(
  "wave-report.schema.json",
);
