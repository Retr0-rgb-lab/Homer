import { Command } from "commander";
import { handleError, type MetaGlobalOpts } from "./commands/context.js";
import { cmdBriefShow } from "./commands/brief.js";
import { cmdInit } from "./commands/init.js";
import { cmdPlaybookList, cmdPlaybookRetire } from "./commands/playbook.js";
import { cmdPrepare } from "./commands/prepare.js";
import { cmdPromote, cmdReject } from "./commands/promote.js";
import { cmdPropose } from "./commands/propose.js";
import { cmdRecordEvent } from "./commands/record-event.js";
import { cmdRecordOutcome } from "./commands/record-outcome.js";
import { cmdStatsRebuild, cmdStatsShow } from "./commands/stats.js";
import { cmdStatus } from "./commands/status.js";
import { cmdValidate } from "./commands/validate.js";
import { cmdVersion } from "./commands/version.js";
import {
  cmdWaveClose,
  cmdWaveOpen,
  cmdWaveSetClaims,
  cmdWaveShow,
} from "./commands/wave.js";

export async function runMetaCli(argv: string[]): Promise<number> {
  const program = new Command();
  program
    .name("homer-meta")
    .description("Homer-meta: dispatch strategy memory above Homer control plane")
    .option("--root <path>", "repository root")
    .option("--json", "JSON output", false);

  const globalOpts = (): MetaGlobalOpts =>
    program.opts() as MetaGlobalOpts;

  program
    .command("version")
    .description("Print version")
    .action(() => {
      process.exitCode = cmdVersion(globalOpts());
    });

  program
    .command("init")
    .description("Initialize .homer-meta/")
    .option("--force", "overwrite config/templates", false)
    .option("--with-skills", "install skills", false)
    .option("--hosts <list>", "hosts for skills", "grok,kimi")
    .action(async (opts: { force?: boolean; withSkills?: boolean; hosts?: string }) => {
      process.exitCode = await cmdInit(globalOpts(), opts);
    });

  program
    .command("status")
    .description("Show meta status")
    .action(() => {
      process.exitCode = cmdStatus(globalOpts());
    });

  program
    .command("prepare")
    .description("Generate planner brief")
    .option("--wave-hint <text>", "hint for this wave")
    .option("--id <brief-id>", "brief id")
    .action(async (opts: { waveHint?: string; id?: string }) => {
      process.exitCode = await cmdPrepare(globalOpts(), opts);
    });

  const wave = program.command("wave").description("Wave lifecycle");

  wave
    .command("open")
    .requiredOption("--id <wave-id>", "wave id")
    .requiredOption("--brief-id <brief-id>", "brief id")
    .option("--claims <list>", "comma-separated claim ids")
    .option("--decomposition <text>", "decomposition summary")
    .option("--parallel <json>", "JSON array of parallel groups")
    .option("--serial-reason <text>", "serial reason")
    .action(
      async (opts: {
        id: string;
        briefId: string;
        claims?: string;
        decomposition?: string;
        parallel?: string;
        serialReason?: string;
      }) => {
        process.exitCode = await cmdWaveOpen(globalOpts(), opts);
      },
    );

  wave
    .command("close")
    .requiredOption("--id <wave-id>", "wave id")
    .option("--abort", "abort instead of close", false)
    .action(async (opts: { id: string; abort?: boolean }) => {
      process.exitCode = await cmdWaveClose(globalOpts(), opts);
    });

  wave
    .command("show")
    .requiredOption("--id <wave-id>", "wave id")
    .action((opts: { id: string }) => {
      process.exitCode = cmdWaveShow(globalOpts(), opts);
    });

  wave
    .command("set-claims")
    .requiredOption("--id <wave-id>", "wave id")
    .requiredOption("--claims <list>", "comma-separated claim ids")
    .option("--merge", "merge with existing", false)
    .action(async (opts: { id: string; claims: string; merge?: boolean }) => {
      process.exitCode = await cmdWaveSetClaims(globalOpts(), opts);
    });

  program
    .command("record-outcome")
    .requiredOption("--claim <id>", "claim id")
    .requiredOption("--wave <id>", "wave id")
    .option("--gate-result <r>", "passed|failed|skipped|released")
    .option("--error-code <code>", "Homer error code")
    .option("--failure-class <c>", "failure class")
    .option("--recovery-action <a>", "D5 recovery action")
    .option("--no-from-homer", "do not read .homer")
    .option("--from-cli-json <file>", "gate CLI JSON file or inline")
    .action(
      async (opts: {
        claim: string;
        wave: string;
        gateResult?: string;
        errorCode?: string;
        failureClass?: string;
        recoveryAction?: string;
        fromHomer?: boolean;
        fromCliJson?: string;
      }) => {
        process.exitCode = await cmdRecordOutcome(globalOpts(), opts);
      },
    );

  program
    .command("record-event")
    .requiredOption("--wave <id>", "wave id")
    .requiredOption(
      "--kind <k>",
      "lease_conflict|budget|claim_exists|path_overlap_warn|other",
    )
    .option("--error-code <code>", "error code")
    .option("--paths <list>", "comma paths")
    .option("--note <text>", "note")
    .option("--from-cli-json <file>", "CLI JSON")
    .action(
      async (opts: {
        wave: string;
        kind: string;
        errorCode?: string;
        paths?: string;
        note?: string;
        fromCliJson?: string;
      }) => {
        process.exitCode = await cmdRecordEvent(globalOpts(), opts);
      },
    );

  program
    .command("promote")
    .requiredOption("--proposal <id>", "proposal id")
    .option("--playbook-id <id>", "playbook id")
    .option("--promoted-by <name>", "promoter", "human")
    .option("--priority <n>", "priority", "100")
    .action(
      async (opts: {
        proposal: string;
        playbookId?: string;
        promotedBy?: string;
        priority?: string;
      }) => {
        process.exitCode = await cmdPromote(globalOpts(), opts);
      },
    );

  program
    .command("reject")
    .requiredOption("--proposal <id>", "proposal id")
    .option("--reason <text>", "reason")
    .action(async (opts: { proposal: string; reason?: string }) => {
      process.exitCode = await cmdReject(globalOpts(), opts);
    });

  const playbook = program.command("playbook").description("Playbook ops");
  playbook
    .command("list")
    .action(() => {
      process.exitCode = cmdPlaybookList(globalOpts());
    });
  playbook
    .command("retire")
    .requiredOption("--id <id>", "playbook id")
    .action(async (opts: { id: string }) => {
      process.exitCode = await cmdPlaybookRetire(globalOpts(), opts);
    });

  const stats = program.command("stats").description("Stats");
  stats
    .command("show")
    .action(() => {
      process.exitCode = cmdStatsShow(globalOpts());
    });
  stats
    .command("rebuild")
    .action(async () => {
      process.exitCode = await cmdStatsRebuild(globalOpts());
    });

  program
    .command("validate")
    .option("--wave <id>", "limit to wave")
    .option("--strict", "strict mode", false)
    .action((opts: { wave?: string; strict?: boolean }) => {
      process.exitCode = cmdValidate(globalOpts(), opts);
    });

  const briefCmd = program.command("brief").description("Brief ops");
  briefCmd
    .command("show")
    .requiredOption("--id <id>", "brief id")
    .action((opts: { id: string }) => {
      process.exitCode = cmdBriefShow(globalOpts(), opts);
    });

  program
    .command("propose")
    .description("Re-run proposal rules for a closed wave")
    .requiredOption("--wave <id>", "wave id")
    .action(async (opts: { wave: string }) => {
      process.exitCode = await cmdPropose(globalOpts(), opts);
    });

  try {
    await program.parseAsync(argv, { from: "user" });
    const code = process.exitCode;
    if (code === undefined || code === null) return 0;
    return typeof code === "number" ? code : Number(code) || 1;
  } catch (e) {
    return handleError(e, argv.includes("--json"));
  }
}
