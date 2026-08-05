/** Required L0 section titles (Chinese, ATX `##`). Spec 02. */
export const L0_REQUIRED_SECTIONS = [
  "目标",
  "非目标",
  "关键决策",
  "红线",
  "验收一句话",
  "将 spawn 谁",
] as const;

export type ParseL0Result =
  | { ok: true }
  | { ok: false; missing: string[] };

/**
 * Parse L0 markdown for the six required section slots.
 * Each `##` heading must match a required title and have a non-empty body
 * (content until the next `##`, trimmed).
 */
export function parseL0(markdown: string): ParseL0Result {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const sections = new Map<string, string>();

  let currentTitle: string | null = null;
  let bodyLines: string[] = [];

  const flush = () => {
    if (currentTitle !== null) {
      sections.set(currentTitle, bodyLines.join("\n").trim());
    }
    bodyLines = [];
  };

  for (const line of lines) {
    const match = /^##\s+(.+?)\s*$/.exec(line);
    if (match) {
      flush();
      currentTitle = match[1]!.trim();
      continue;
    }
    if (currentTitle !== null) {
      bodyLines.push(line);
    }
  }
  flush();

  const missing: string[] = [];
  for (const title of L0_REQUIRED_SECTIONS) {
    if (!sections.has(title) || sections.get(title) === "") {
      missing.push(title);
    }
  }

  if (missing.length > 0) {
    return { ok: false, missing };
  }
  return { ok: true };
}
