import picomatch from "picomatch";

export function normalizeRepoPath(p: string): string {
  let s = p.replace(/\\/g, "/").replace(/^\.\//, "");
  s = s.replace(/\/+/g, "/");
  if (s.startsWith("/")) s = s.slice(1);
  if (s.endsWith("/") && s.length > 1) s = s.slice(0, -1);
  return s;
}

export type PatternClass =
  | "GLOBSTAR_ALL"
  | "DIR_PREFIX"
  | "LITERAL"
  | "OTHER";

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

/**
 * Match file path against a glob pattern (picomatch, `{ dot: true }`).
 * Slash-free patterns (e.g. `*.ts`) also match basenames of nested paths
 * so lease vector j (`*.ts` vs `src/a.ts`) holds under OTHER+LITERAL.
 */
export function matchPattern(pattern: string, filePath: string): boolean {
  const pat = normalizeRepoPath(pattern);
  const fp = normalizeRepoPath(filePath);
  if (picomatch(pat, { dot: true })(fp)) return true;
  // basename only for patterns without `/` — avoids breaking `src/**` etc.
  if (!pat.includes("/")) {
    return picomatch(pat, { dot: true, basename: true })(fp);
  }
  return false;
}
