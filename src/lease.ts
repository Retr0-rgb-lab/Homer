import {
  classifyPattern,
  dirPrefix,
  matchPattern,
  normalizeRepoPath,
} from "./paths.js";

/**
 * Single-pattern conflict check (symmetric). Spec 03 §2.1.
 */
export function conflictsPattern(rawA: string, rawB: string): boolean {
  const A = normalizeRepoPath(rawA);
  const B = normalizeRepoPath(rawB);
  const cA = classifyPattern(A);
  const cB = classifyPattern(B);

  // 1. GLOBSTAR_ALL
  if (cA === "GLOBSTAR_ALL" || cB === "GLOBSTAR_ALL") return true;

  // 2. both LITERAL
  if (cA === "LITERAL" && cB === "LITERAL") return A === B;

  // 3. LITERAL + DIR_PREFIX
  if (cA === "LITERAL" && cB === "DIR_PREFIX") {
    const pref = dirPrefix(B)!;
    return A === pref || A.startsWith(pref + "/");
  }
  if (cB === "LITERAL" && cA === "DIR_PREFIX") {
    const pref = dirPrefix(A)!;
    return B === pref || B.startsWith(pref + "/");
  }

  // 4. both DIR_PREFIX
  if (cA === "DIR_PREFIX" && cB === "DIR_PREFIX") {
    const pA = dirPrefix(A)!;
    const pB = dirPrefix(B)!;
    return pA === pB || pA.startsWith(pB + "/") || pB.startsWith(pA + "/");
  }

  // 5. LITERAL + OTHER → match(OTHER, LITERAL)
  if (cA === "LITERAL" && cB === "OTHER") return matchPattern(B, A);
  if (cB === "LITERAL" && cA === "OTHER") return matchPattern(A, B);

  // 6. OTHER involved (not covered by 5) — v1 conservative
  if (cA === "OTHER" || cB === "OTHER") {
    if (A === B) return true;
    return true;
  }

  return true;
}

export function conflicts(a: string[], b: string[]): boolean {
  for (const x of a) {
    for (const y of b) {
      if (conflictsPattern(x, y)) return true;
    }
  }
  return false;
}

/**
 * Whether holder pattern H covers claim pattern G. Spec 03 §2.3.
 */
export function covers(rawH: string, rawG: string): boolean {
  const H = normalizeRepoPath(rawH);
  const G = normalizeRepoPath(rawG);
  const cH = classifyPattern(H);
  const cG = classifyPattern(G);

  // 1. H is GLOBSTAR_ALL
  if (cH === "GLOBSTAR_ALL") return true;

  // 2. both LITERAL
  if (cH === "LITERAL" && cG === "LITERAL") return H === G;

  // 3. H DIR_PREFIX, G LITERAL
  if (cH === "DIR_PREFIX" && cG === "LITERAL") {
    const pref = dirPrefix(H)!;
    return G === pref || G.startsWith(pref + "/");
  }

  // 4. both DIR_PREFIX — G under H
  if (cH === "DIR_PREFIX" && cG === "DIR_PREFIX") {
    const pH = dirPrefix(H)!;
    const pG = dirPrefix(G)!;
    return pG === pH || pG.startsWith(pH + "/");
  }

  // 5. H LITERAL, G not same literal
  if (cH === "LITERAL") return false;

  // 6. other — false in v1
  return false;
}
