import { describe, it, expect } from "vitest";
import { getVersion } from "../src/version.js";

describe("getVersion", () => {
  it("returns semver-like string", () => {
    expect(getVersion()).toMatch(/^\d+\.\d+\.\d+/);
  });
});
