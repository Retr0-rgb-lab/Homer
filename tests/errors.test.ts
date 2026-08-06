import { describe, it, expect } from "vitest";
import { HomerError } from "../src/errors.js";

describe("HomerError", () => {
  it("maps NOT_INITIALIZED to 3", () => {
    expect(new HomerError("NOT_INITIALIZED", "x").exitCode).toBe(3);
  });

  it("maps CLAIM_CONFLICT to 4", () => {
    expect(new HomerError("CLAIM_CONFLICT", "x").exitCode).toBe(4);
  });

  it("maps SCHEMA_INVALID to 1", () => {
    expect(new HomerError("SCHEMA_INVALID", "x").exitCode).toBe(1);
  });

  it("maps VERSION_MISMATCH to 1", () => {
    expect(new HomerError("VERSION_MISMATCH", "x").exitCode).toBe(1);
  });

  it("maps UNFROZEN to 4", () => {
    expect(new HomerError("UNFROZEN", "x").exitCode).toBe(4);
  });

  it("exposes code and optional details", () => {
    const err = new HomerError("L1_INVALID", "bad l1", { field: "title" });
    expect(err.code).toBe("L1_INVALID");
    expect(err.message).toBe("bad l1");
    expect(err.details).toEqual({ field: "title" });
    expect(err.name).toBe("HomerError");
  });
});
