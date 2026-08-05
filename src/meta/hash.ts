import { createHash } from "node:crypto";

/** Recursively sort object keys; preserve array order. */
export function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    out[k] = canonicalize(obj[k]);
  }
  return out;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Hash a brief object excluding brief_hash. */
export function hashBrief(brief: Record<string, unknown>): string {
  const { brief_hash: _drop, ...rest } = brief;
  return sha256Hex(canonicalJson(rest));
}

export function proposalId(ruleId: string, key: string, waveId: string): string {
  const h = sha256Hex(`${ruleId}|${key}|${waveId}`).slice(0, 8);
  return `p_${h}`;
}
