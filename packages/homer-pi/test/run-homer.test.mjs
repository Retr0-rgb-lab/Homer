import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import {
  buildHomerArgv,
  formatCliResult,
  resolveHomerInvocation,
  runHomerCli,
} from "../extensions/lib/run-homer.ts";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const homerJs = join(repoRoot, "bin", "homer.js");

describe("resolveHomerInvocation", () => {
  it("prefers HOMER_BIN as direct command when not a JS file", () => {
    const inv = resolveHomerInvocation({
      HOMER_BIN: "/custom/homer",
      PATH: "",
    });
    assert.equal(inv.kind, "bin");
    assert.equal(inv.command, "/custom/homer");
    assert.deepEqual(inv.prefixArgs, []);
  });

  it("runs .js HOMER_BIN via node", () => {
    const inv = resolveHomerInvocation({
      HOMER_BIN: "/repo/bin/homer.js",
      PATH: "",
    });
    assert.equal(inv.kind, "bin");
    assert.equal(inv.command, process.execPath);
    assert.deepEqual(inv.prefixArgs, ["/repo/bin/homer.js"]);
  });

  it("falls back to npx when homer not on PATH", () => {
    const inv = resolveHomerInvocation({
      PATH: "",
      Path: "",
    });
    assert.equal(inv.kind, "npx");
    assert.ok(inv.prefixArgs.includes("--package=@pelec/homer"));
    assert.ok(inv.prefixArgs.includes("homer"));
  });
});

describe("buildHomerArgv", () => {
  it("prefixes npx args before subcommand", () => {
    const { command, argv } = buildHomerArgv(
      {
        kind: "npx",
        command: "npx",
        prefixArgs: ["--yes", "--package=@pelec/homer", "homer"],
      },
      ["status", "--json"],
    );
    assert.equal(command, "npx");
    assert.deepEqual(argv, [
      "--yes",
      "--package=@pelec/homer",
      "homer",
      "status",
      "--json",
    ]);
  });
});

describe("formatCliResult", () => {
  it("includes exit code and streams", () => {
    const text = formatCliResult({
      exitCode: 0,
      stdout: "ok\n",
      stderr: "",
      argv: ["homer", "version"],
    });
    assert.match(text, /exit_code: 0/);
    assert.match(text, /homer version/);
    assert.match(text, /ok/);
  });
});

describe("runHomerCli integration", () => {
  it("runs monorepo bin/homer.js via HOMER_BIN", async () => {
    const result = await runHomerCli(["version"], {
      env: { ...process.env, HOMER_BIN: homerJs },
      cwd: repoRoot,
      timeoutMs: 30_000,
    });
    assert.equal(result.exitCode, 0, result.stderr || result.stdout);
    assert.match(result.stdout + result.stderr, /\d+\.\d+/);
  });
});
