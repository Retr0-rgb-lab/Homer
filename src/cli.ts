import { Command, CommanderError } from "commander";
import { HomerError } from "./errors.js";
import { cmdClaim, UsageError } from "./commands/claim.js";
import {
  defaultIo,
  type CliIo,
  type GlobalOpts,
  emitFail,
} from "./commands/context.js";
import { cmdFreeze } from "./commands/freeze.js";
import { cmdEvidenceInit } from "./commands/evidence.js";
import { cmdGate } from "./commands/gate.js";
import { cmdInit } from "./commands/init.js";
import { cmdRelease } from "./commands/release.js";
import { cmdStatus } from "./commands/status.js";
import { cmdValidate } from "./commands/validate.js";
import { cmdVersion } from "./commands/version.js";
import { getVersion } from "./version.js";

export interface RunCliOptions {
  cwd?: string;
  io?: CliIo;
}

/**
 * Run the Homer CLI with the given argv (without node/executable).
 * Returns a process exit code (0/1/2/3/4).
 */
export async function runCli(
  argv: string[],
  opts?: RunCliOptions,
): Promise<number> {
  const cwd = opts?.cwd ?? process.cwd();
  const io = opts?.io ?? defaultIo();

  const program = new Command();
  program
    .name("homer")
    .description("Homer control plane CLI")
    .version(getVersion(), "-V, --version", "output the version number")
    .option("--root <path>", "repository root (default: auto-discover)")
    .option("--json", "machine-readable JSON on stdout", false)
    .helpOption("-h, --help", "display help for command")
    .showHelpAfterError(false)
    .exitOverride()
    .configureOutput({
      writeOut: (str) => io.log(str.replace(/\n$/, "")),
      writeErr: (str) => io.error(str.replace(/\n$/, "")),
    });

  // Hold the action promise so we can await after parseAsync.
  let action: Promise<void> | null = null;

  const globals = (): GlobalOpts => {
    const o = program.opts<{ root?: string; json?: boolean }>();
    return {
      root: o.root,
      json: Boolean(o.json),
      cwd,
      io,
    };
  };

  program
    .command("version")
    .description("print Homer version")
    .action(() => {
      action = cmdVersion(globals());
    });

  program
    .command("init")
    .description("initialize .homer/ board layout")
    .option(
      "--hosts <list>",
      "comma-separated hosts: agents,grok,kimi (default: agents)",
    )
    .option("--force", "overwrite existing draft/config when present", false)
    .action((cmdOpts: { hosts?: string; force?: boolean }) => {
      action = cmdInit(globals(), cmdOpts);
    });

  program
    .command("freeze")
    .description("freeze draft contract to a new version")
    .option("--draft <dir>", "draft directory (default: .homer/contracts/_draft)")
    .option("--approved-by <name>", "approver name", "human")
    .action((cmdOpts: { draft?: string; approvedBy?: string }) => {
      action = cmdFreeze(globals(), cmdOpts);
    });

  program
    .command("status")
    .description("show current contract and active claims")
    .action(() => {
      action = cmdStatus(globals());
    });

  program
    .command("claim")
    .description("create a path lease claim")
    .option("--paths <list>", "comma-separated allowed paths")
    .option("--owner <id>", "claim owner id")
    .option("--id <claim-id>", "optional claim id")
    .option("--from <file>", "load claim fields from JSON file")
    .action(
      (cmdOpts: {
        paths?: string;
        owner?: string;
        id?: string;
        from?: string;
      }) => {
        action = cmdClaim(globals(), cmdOpts);
      },
    );

  program
    .command("release")
    .description("release or fail an active claim")
    .argument("<claim-id>", "claim id to release")
    .option("--status <status>", "released|failed", "released")
    .action((claimId: string, cmdOpts: { status?: string }) => {
      action = cmdRelease(globals(), claimId, cmdOpts);
    });

  program
    .command("validate")
    .description("validate contract / claims / evidence schemas")
    .option("--all", "validate everything (default when no other flags)")
    .option("--contract", "validate current frozen contract")
    .option("--claim <id>", "validate a claim file")
    .option("--evidence <id>", "validate evidence return for claim id")
    .action(
      (cmdOpts: {
        all?: boolean;
        contract?: boolean;
        claim?: string;
        evidence?: string;
      }) => {
        action = cmdValidate(globals(), cmdOpts);
      },
    );

  program
    .command("evidence")
    .description("evidence helpers (scaffold return.json)")
    .command("init")
    .description("write a schema-valid return.json skeleton for a claim")
    .requiredOption("--claim <id>", "claim id")
    .option("--force", "overwrite existing return.json", false)
    .action((cmdOpts: { claim?: string; force?: boolean }) => {
      action = cmdEvidenceInit(globals(), cmdOpts);
    });

  program
    .command("gate")
    .description("run gate checks and mark claim completed on success")
    .requiredOption("--claim <id>", "claim id to gate")
    .option(
      "--allow-open-questions",
      "allow non-empty open_questions in return packet",
      false,
    )
    .action((cmdOpts: { claim?: string; allowOpenQuestions?: boolean }) => {
      action = cmdGate(globals(), cmdOpts);
    });

  // Bare `homer` / no args → help, exit 0 (bin legacy) or usage?
  // Spec: usage errors → 2. Empty invocation shows help with exit 0 via commander default.
  // Keep exit 0 when only help is shown.

  try {
    await program.parseAsync(argv, { from: "user" });
    if (action) await action;
    return 0;
  } catch (err) {
    return handleError(err, globals());
  }
}

function handleError(err: unknown, g: GlobalOpts): number {
  if (err instanceof UsageError) {
    emitFail(g, `FAIL usage: ${err.message}`, "USAGE", { message: err.message });
    return 2;
  }

  if (err instanceof HomerError) {
    emitFail(g, `FAIL ${err.code}: ${err.message}`, err.code, err.details);
    return err.exitCode;
  }

  if (err instanceof CommanderError) {
    // help displayed (exitCode 0) or usage error (1 from commander) → map to 2 for bad usage
    if (err.code === "commander.helpDisplayed" || err.code === "commander.version") {
      return 0;
    }
    // missing required option / unknown command / etc.
    const msg = err.message || "invalid usage";
    // Avoid double-printing if commander already wrote to stderr
    if (g.json) {
      emitFail(g, `FAIL usage: ${msg}`, "USAGE", { message: msg });
    }
    return 2;
  }

  const message = err instanceof Error ? err.message : String(err);
  emitFail(g, `FAIL: ${message}`, "INTERNAL", { message });
  return 1;
}
