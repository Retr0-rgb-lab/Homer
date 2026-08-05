import { describe, it, expect } from "vitest";
import { conflictsPattern, conflicts, covers } from "../src/lease.js";

const vectors: [string, string, boolean, string][] = [
  ["src/foo.ts", "src/foo.ts", true, "a"],
  ["src/foo.ts", "src/**", true, "b"],
  ["src/a/**", "src/b/**", false, "c"],
  ["src/**", "tests/**", false, "d"],
  ["package-lock.json", "package-lock.json", true, "e"],
  ["**/*", "x", true, "f"],
  ["src/**", "src/foo/**", true, "g"],
  ["src/foo.ts", "tests/**", false, "h"],
  ["foo", "foo/**", true, "i"],
  ["*.ts", "src/a.ts", true, "j"],
  ["src/**/*.ts", "src/**/*.js", true, "k"],
  ["src/**/*.ts", "src/**/*.ts", true, "l"],
];

describe("conflictsPattern golden", () => {
  for (const [a, b, exp, id] of vectors) {
    it(`vector ${id}: ${a} vs ${b}`, () => {
      expect(conflictsPattern(a, b)).toBe(exp);
      expect(conflictsPattern(b, a)).toBe(exp);
    });
  }
});

describe("covers", () => {
  it("DIR_PREFIX covers nested", () => {
    expect(covers("src/**", "src/foo.ts")).toBe(true);
    expect(covers("src/**", "src/foo/**")).toBe(true);
    expect(covers("src/foo/**", "src/**")).toBe(false);
    expect(covers("**/*", "anything")).toBe(true);
    expect(covers("src/a.ts", "src/a.ts")).toBe(true);
    expect(covers("src/a.ts", "src/b.ts")).toBe(false);
  });
});

describe("conflicts arrays", () => {
  it("detects any pair", () => {
    expect(conflicts(["src/a/**"], ["src/b/**"])).toBe(false);
    expect(conflicts(["src/**"], ["src/foo.ts"])).toBe(true);
  });
});
