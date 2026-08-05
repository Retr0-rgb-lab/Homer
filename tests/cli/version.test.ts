import { describe, it, expect } from "vitest";
import { runCli } from "../../src/cli.js";
import { getVersion } from "../../src/version.js";

function captureIo() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: {
      log: (line: string) => out.push(line),
      error: (line: string) => err.push(line),
    },
  };
}

describe("cli version", () => {
  it("runCli(['version']) returns 0 and prints version", async () => {
    const { out, err, io } = captureIo();
    const code = await runCli(["version"], { io });
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(out.join("\n")).toContain(getVersion());
  });

  it("--json version emits ok payload", async () => {
    const { out, io } = captureIo();
    const code = await runCli(["--json", "version"], { io });
    expect(code).toBe(0);
    const payload = JSON.parse(out[0]!);
    expect(payload).toMatchObject({ ok: true, version: getVersion() });
  });

  it("--help lists all eight commands", async () => {
    const { out, io } = captureIo();
    const code = await runCli(["--help"], { io });
    expect(code).toBe(0);
    const text = out.join("\n");
    for (const cmd of [
      "version",
      "init",
      "freeze",
      "status",
      "claim",
      "release",
      "validate",
      "gate",
    ]) {
      expect(text).toContain(cmd);
    }
  });
});
