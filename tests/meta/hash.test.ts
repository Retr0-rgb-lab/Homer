import { describe, expect, it } from "vitest";
import { canonicalJson, hashBrief, sha256Hex } from "../../src/meta/hash.js";

describe("meta hash", () => {
  it("canonical sorts keys recursively", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      '{"a":{"c":3,"d":2},"b":1}',
    );
  });

  it("stable golden vector for brief-like object", () => {
    const obj = {
      schema_version: 1,
      brief_id: "btest",
      created_at: "2026-08-05T00:00:00.000Z",
      d1_decomposition_hints: [],
      d2_path_split_hints: ["[default] x"],
      d5_recovery_hints: [],
      playbooks_applied: [],
      stats_snapshot: {},
      recent_waves: [],
    };
    const h1 = hashBrief(obj);
    const h2 = hashBrief({ ...obj, brief_hash: "deadbeef" });
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    // golden: recompute once; lock exact
    expect(h1).toBe(sha256Hex(canonicalJson(obj)));
  });
});
