import { describe, it, expect } from "vitest";
import { parseL0 } from "../src/l0.js";

const good = `
# L0
## 目标
做 X
## 非目标
不做 Y
## 关键决策
用 Z
## 红线
禁止 payment
## 验收一句话
tests green
## 将 spawn 谁
2 implementers
`;

describe("parseL0", () => {
  it("accepts complete L0", () => {
    expect(parseL0(good).ok).toBe(true);
  });

  it("rejects missing section", () => {
    const r = parseL0("## 目标\nhi\n");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.missing.length).toBeGreaterThan(0);
  });

  it("rejects empty body", () => {
    const r = parseL0(good.replace("做 X", "   "));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.missing).toContain("目标");
  });

  it("reports all missing section titles", () => {
    const r = parseL0("# empty\n");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.missing).toEqual([
        "目标",
        "非目标",
        "关键决策",
        "红线",
        "验收一句话",
        "将 spawn 谁",
      ]);
    }
  });
});
