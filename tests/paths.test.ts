import { describe, it, expect } from "vitest";
import {
  normalizeRepoPath,
  classifyPattern,
  dirPrefix,
  matchPattern,
} from "../src/paths.js";

describe("normalizeRepoPath", () => {
  it("normalizes slashes and dots", () => {
    expect(normalizeRepoPath(".\\src\\foo.ts")).toBe("src/foo.ts");
    expect(normalizeRepoPath("./src/foo.ts")).toBe("src/foo.ts");
    expect(normalizeRepoPath("src//bar.ts")).toBe("src/bar.ts");
  });

  it("strips leading slash and trailing slash", () => {
    expect(normalizeRepoPath("/src/foo.ts")).toBe("src/foo.ts");
    expect(normalizeRepoPath("src/dir/")).toBe("src/dir");
  });
});

describe("classifyPattern", () => {
  it("classifies", () => {
    expect(classifyPattern("**/*")).toBe("GLOBSTAR_ALL");
    expect(classifyPattern("**")).toBe("GLOBSTAR_ALL");
    expect(classifyPattern("src/**")).toBe("DIR_PREFIX");
    expect(classifyPattern("src/foo.ts")).toBe("LITERAL");
    expect(classifyPattern("*.ts")).toBe("OTHER");
    expect(classifyPattern("src/**/*.ts")).toBe("OTHER");
  });
});

describe("dirPrefix", () => {
  it("returns prefix for DIR_PREFIX", () => {
    expect(dirPrefix("src/**")).toBe("src");
    expect(dirPrefix("src/foo/**")).toBe("src/foo");
    expect(dirPrefix("src/foo.ts")).toBe(null);
  });
});

describe("matchPattern", () => {
  it("matches with picomatch dot option", () => {
    expect(matchPattern("src/**", "src/foo.ts")).toBe(true);
    expect(matchPattern("*.ts", "a.ts")).toBe(true);
    expect(matchPattern("src/**", "tests/foo.ts")).toBe(false);
  });
});
