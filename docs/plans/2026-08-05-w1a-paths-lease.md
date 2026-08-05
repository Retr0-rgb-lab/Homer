# W1a Paths + Lease — Implementation Plan

> **For agentic workers:** TDD pure functions. Spec: `docs/specs/03-claim-lease.md` v1.1 §2.

**Goal:** Path normalization and lease conflict/cover algorithms with golden vectors a–l.

**Architecture:** Pure functions, no filesystem I/O.

**Tech Stack:** TypeScript, picomatch, vitest

## Global Constraints

See `docs/plans/README.md`. Spec 03 §2.1–2.3 must be followed **verbatim** for vectors a–l.

**Depends on:** W0  
**Parallel with:** W1b  
**File exclusivity:** only files below

---

### Task 1: Path normalization

**Files:**
- Create: `src/paths.ts`
- Create: `tests/paths.test.ts`

**Interfaces:**
- Produces:
  - `normalizeRepoPath(p: string): string` — POSIX, strip `./`, no leading `/`, backslash→slash
  - `classifyPattern(p: string): "GLOBSTAR_ALL" | "DIR_PREFIX" | "LITERAL" | "OTHER"`
  - `dirPrefix(p: string): string | null` — for `DIR_PREFIX`, return prefix without `/**`

- [ ] **Step 1: Failing tests**

```ts
// tests/paths.test.ts
import { describe, it, expect } from "vitest";
import { normalizeRepoPath, classifyPattern, dirPrefix } from "../src/paths.js";

describe("normalizeRepoPath", () => {
  it("normalizes slashes and dots", () => {
    expect(normalizeRepoPath(".\\src\\foo.ts")).toBe("src/foo.ts");
    expect(normalizeRepoPath("./src/foo.ts")).toBe("src/foo.ts");
    expect(normalizeRepoPath("src//bar.ts")).toBe("src/bar.ts");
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
```

- [ ] **Step 2: Implement `src/paths.ts`**

```ts
import path from "node:path";

export function normalizeRepoPath(p: string): string {
  let s = p.replace(/\\/g, "/").replace(/^\.\//, "");
  s = s.replace(/\/+/g, "/");
  if (s.startsWith("/")) s = s.slice(1);
  if (s.endsWith("/") && s.length > 1) s = s.slice(0, -1);
  return s;
}

export type PatternClass = "GLOBSTAR_ALL" | "DIR_PREFIX" | "LITERAL" | "OTHER";

export function classifyPattern(raw: string): PatternClass {
  const p = normalizeRepoPath(raw);
  if (p === "**" || p === "**/*" || p === "**/**") return "GLOBSTAR_ALL";
  if (p.endsWith("/**")) return "DIR_PREFIX";
  if (!/[*?\[]/.test(p)) return "LITERAL";
  return "OTHER";
}

export function dirPrefix(raw: string): string | null {
  const p = normalizeRepoPath(raw);
  if (!p.endsWith("/**")) return null;
  return p.slice(0, -3);
}

export function matchPattern(pattern: string, filePath: string): boolean {
  // re-export or implement with picomatch — used by gate
  const pm = requirePicomatch();
  return pm(normalizeRepoPath(pattern), { dot: true })(normalizeRepoPath(filePath));
}

function requirePicomatch(): (pat: string, opts?: object) => (s: string) => boolean {
  // dynamic import style for ESM:
  // implement using: import picomatch from "picomatch";
  throw new Error("wire picomatch in full implementation");
}
```

Implement `matchPattern` properly with:

```ts
import picomatch from "picomatch";

export function matchPattern(pattern: string, filePath: string): boolean {
  const isMatch = picomatch(normalizeRepoPath(pattern), { dot: true });
  return isMatch(normalizeRepoPath(filePath));
}
```

Add `@types` if needed — picomatch may ship types.

- [ ] **Step 3: `npm test` PASS for paths**

- [ ] **Step 4: Commit**

```bash
git add src/paths.ts tests/paths.test.ts package.json package-lock.json
git commit -m "feat(w1a): path normalize and pattern classification"
```

---

### Task 2: Lease conflict + cover

**Files:**
- Create: `src/lease.ts`
- Create: `tests/lease.test.ts`

**Interfaces:**
- Consumes: `classifyPattern`, `dirPrefix`, `normalizeRepoPath`, `matchPattern` from `paths.ts`
- Produces:
  - `conflictsPattern(a: string, b: string): boolean`
  - `conflicts(a: string[], b: string[]): boolean`
  - `covers(h: string, g: string): boolean`

- [ ] **Step 1: Golden vector tests (a–l) — must match spec 03 table**

```ts
// tests/lease.test.ts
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
```

- [ ] **Step 2: Implement per spec 03 algorithm**

```ts
// src/lease.ts — implement conflictsPattern exactly as docs/specs/03-claim-lease.md §2.1
import {
  classifyPattern,
  dirPrefix,
  matchPattern,
  normalizeRepoPath,
} from "./paths.js";

export function conflictsPattern(rawA: string, rawB: string): boolean {
  const A = normalizeRepoPath(rawA);
  const B = normalizeRepoPath(rawB);
  const cA = classifyPattern(A);
  const cB = classifyPattern(B);

  if (cA === "GLOBSTAR_ALL" || cB === "GLOBSTAR_ALL") return true;

  if (cA === "LITERAL" && cB === "LITERAL") return A === B;

  if (cA === "LITERAL" && cB === "DIR_PREFIX") {
    const pref = dirPrefix(B)!;
    return A === pref || A.startsWith(pref + "/");
  }
  if (cB === "LITERAL" && cA === "DIR_PREFIX") {
    const pref = dirPrefix(A)!;
    return B === pref || B.startsWith(pref + "/");
  }

  if (cA === "DIR_PREFIX" && cB === "DIR_PREFIX") {
    const pA = dirPrefix(A)!;
    const pB = dirPrefix(B)!;
    return pA === pB || pA.startsWith(pB + "/") || pB.startsWith(pA + "/");
  }

  if (cA === "LITERAL" && cB === "OTHER") return matchPattern(B, A);
  if (cB === "LITERAL" && cA === "OTHER") return matchPattern(A, B);

  // OTHER involved — v1 conservative
  if (cA === "OTHER" || cB === "OTHER") {
    if (A === B) return true;
    return true;
  }
  return true;
}

export function conflicts(a: string[], b: string[]): boolean {
  for (const x of a) for (const y of b) if (conflictsPattern(x, y)) return true;
  return false;
}

export function covers(rawH: string, rawG: string): boolean {
  const H = normalizeRepoPath(rawH);
  const G = normalizeRepoPath(rawG);
  const cH = classifyPattern(H);
  const cG = classifyPattern(G);

  if (cH === "GLOBSTAR_ALL") return true;
  if (cH === "LITERAL" && cG === "LITERAL") return H === G;
  if (cH === "DIR_PREFIX" && cG === "LITERAL") {
    const pref = dirPrefix(H)!;
    return G === pref || G.startsWith(pref + "/");
  }
  if (cH === "DIR_PREFIX" && cG === "DIR_PREFIX") {
    const pH = dirPrefix(H)!;
    const pG = dirPrefix(G)!;
    return pG === pH || pG.startsWith(pH + "/");
  }
  if (cH === "LITERAL") return false;
  return false;
}
```

- [ ] **Step 3: All lease tests PASS**

- [ ] **Step 4: Commit**

```bash
git add src/lease.ts src/paths.ts tests/lease.test.ts tests/paths.test.ts
git commit -m "feat(w1a): lease conflict and cover golden vectors a-l"
```

---

## Acceptance

- [ ] Vectors a–l all green (symmetric)  
- [ ] covers cases pass  
- [ ] No domain/board code in this wave  

## Spec coverage

- 03 §2.1, §2.3 covers  
