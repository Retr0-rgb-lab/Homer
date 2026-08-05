import { Command } from "commander";
import { resolve } from "node:path";
import {
  listPlaybooks,
  listProposals,
  listWaves,
  readBrief,
  readHomerCurrent,
  readStatsGlobal,
  readWave,
  readWaveReport,
} from "./board.js";
import { prepareBrief } from "./brief.js";
import { MetaError } from "./errors.js";
import { recordEvent } from "./events.js";
import { initMeta } from "./init.js";
import { recordOutcome } from "./outcome.js";
import {
  promoteProposal,
  rejectProposal,
  retirePlaybook,
} from "./proposals.js";
import { findMetaRepoRoot, requireMetaRoot } from "./root.js";
import { rebuildStats } from "./stats.js";
import { assertValidate, validateMeta } from "./validate.js";
import { getMetaVersion } from "./version.js";
import { closeWave, openWave, setWaveClaims } from "./wave.js";
import type { GateResult, RecoveryAction, WaveEvent } from "./types.js";

function printResult(
  json: boolean,
  payload: Record<string, unknown>,
  code = 0,
): number {
  if (json) {
    process.stdout.write(JSON.stringify({ ok: code === 0, ...payload }) + "\n");
  } else if (payload.message) {
    process.stdout.write(String(payload.message) + "\n");
  } else {
    process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
  }
  return code;
}

function handleError(err: unknown, json: boolean): number {
  if (err instanceof MetaError) {
    if (json) {
      process.stdout.write(
        JSON.stringify({
          ok: false,
          code: err.code,
          message: err.message,
          details: err.details,
        }) + "\n",
      );
    } else {
      process.stderr.write(`error: ${err.code}: ${err.message}\n`);
    }
    return err.exitCode;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (json) {
    process.stdout.write(
      JSON.stringify({ ok: false, code: "GENERIC", message: msg }) + "\n",
    );
  } else {
    process.stderr.write(`error: ${msg}\n`);
  }
  return 1;
}

function resolveRoot(rootFlag: string | undefined): string {
  if (rootFlag) return resolve(rootFlag);
  const found = findMetaRepoRoot(process.cwd());
  return found ?? process.cwd();
}

export async function runMetaCli(argv: string[]): Promise<number> {
  const program = new Command();
  program
    .name("homer-meta")
    .description("Homer-meta: dispatch strategy memory above Homer control plane")
    .option("--root <path>", "repository root")
    .option("--json", "JSON output", false);

  program
    .command("version")
    .description("Print version")
    .action(() => {
      const g = program.opts() as { json?: boolean };
      printResult(Boolean(g.json), {
        version: getMetaVersion(),
        message: getMetaVersion(),
      });
    });

  program
    .command("init")
    .description("Initialize .homer-meta/")
    .option("--force", "overwrite config/templates", false)
    .option("--with-skills", "install skills", false)
    .option("--hosts <list>", "hosts for skills", "grok,kimi")
    .action(async (opts: { force?: boolean; withSkills?: boolean; hosts?: string }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = resolveRoot(g.root);
        const hosts = (opts.hosts ?? "grok,kimi").split(",").map((s) => s.trim());
        const r = await initMeta({
          root,
          force: opts.force,
          withSkills: opts.withSkills,
          hosts,
        });
        printResult(Boolean(g.json), {
          root,
          created: r.created,
          message: `initialized .homer-meta at ${root}`,
        });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  program
    .command("status")
    .description("Show meta status")
    .action(() => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const waves = listWaves(root);
        const open = waves.filter((w) => w.status === "open");
        const props = listProposals(root);
        const pbs = listPlaybooks(root);
        const stats = readStatsGlobal(root);
        const current = readHomerCurrent(root);
        printResult(Boolean(g.json), {
          root,
          open_waves: open.map((w) => w.wave_id),
          proposals: {
            proposed: props.filter((p) => p.status === "proposed").length,
            promoted: props.filter((p) => p.status === "promoted").length,
            rejected: props.filter((p) => p.status === "rejected").length,
          },
          playbooks_active: pbs.filter((p) => p.status === "active").length,
          stats,
          homer_current: current?.version ?? null,
        });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  program
    .command("prepare")
    .description("Generate planner brief")
    .option("--wave-hint <text>", "hint for this wave")
    .option("--id <brief-id>", "brief id")
    .action(async (opts: { waveHint?: string; id?: string }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const brief = await prepareBrief({
          root,
          briefId: opts.id,
          waveHint: opts.waveHint,
        });
        printResult(Boolean(g.json), {
          brief_id: brief.brief_id,
          brief_hash: brief.brief_hash,
          message: `${brief.brief_id} ${brief.brief_hash}`,
        });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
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
        const g = program.opts() as { root?: string; json?: boolean };
        try {
          const root = requireMetaRoot(resolveRoot(g.root));
          let parallel_groups: string[][] = [];
          if (opts.parallel) {
            parallel_groups = JSON.parse(opts.parallel) as string[][];
          }
          const w = await openWave({
            root,
            waveId: opts.id,
            briefId: opts.briefId,
            claims: opts.claims?.split(",").map((s) => s.trim()).filter(Boolean),
            dispatchLog: {
              decomposition_summary: opts.decomposition ?? "",
              parallel_groups,
              serial_reason: opts.serialReason,
            },
          });
          printResult(Boolean(g.json), {
            wave_id: w.wave_id,
            brief_hash: w.brief_hash,
            message: `opened ${w.wave_id}`,
          });
        } catch (e) {
          process.exitCode = handleError(e, Boolean(g.json));
        }
      },
    );

  wave
    .command("close")
    .requiredOption("--id <wave-id>", "wave id")
    .option("--abort", "abort instead of close", false)
    .action(async (opts: { id: string; abort?: boolean }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const r = await closeWave({
          root,
          waveId: opts.id,
          abort: opts.abort,
        });
        printResult(Boolean(g.json), {
          wave_id: r.wave.wave_id,
          status: r.wave.status,
          proposal_ids: r.proposalIds,
          report: r.report,
          message: `closed ${r.wave.wave_id}`,
        });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  wave
    .command("show")
    .requiredOption("--id <wave-id>", "wave id")
    .action((opts: { id: string }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const w = readWave(root, opts.id);
        if (!w) throw new MetaError("WAVE_NOT_FOUND", `wave ${opts.id}`);
        const report = readWaveReport(root, opts.id);
        printResult(Boolean(g.json), { wave: w, report });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  wave
    .command("set-claims")
    .requiredOption("--id <wave-id>", "wave id")
    .requiredOption("--claims <list>", "comma-separated claim ids")
    .option("--merge", "merge with existing", false)
    .action(async (opts: { id: string; claims: string; merge?: boolean }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const w = await setWaveClaims({
          root,
          waveId: opts.id,
          claims: opts.claims.split(",").map((s) => s.trim()).filter(Boolean),
          merge: opts.merge,
        });
        printResult(Boolean(g.json), {
          wave_id: w.wave_id,
          planned_claims: w.planned_claims,
        });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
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
        const g = program.opts() as { root?: string; json?: boolean };
        try {
          const root = requireMetaRoot(resolveRoot(g.root));
          const outcome = await recordOutcome({
            root,
            claimId: opts.claim,
            waveId: opts.wave,
            gateResult: opts.gateResult as GateResult | undefined,
            errorCode: opts.errorCode,
            failureClass: opts.failureClass as never,
            recoveryAction: opts.recoveryAction as RecoveryAction | undefined,
            fromHomer: opts.fromHomer !== false,
            fromCliJson: opts.fromCliJson,
          });
          printResult(Boolean(g.json), { outcome, message: `recorded ${outcome.claim_id}` });
        } catch (e) {
          process.exitCode = handleError(e, Boolean(g.json));
        }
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
        const g = program.opts() as { root?: string; json?: boolean };
        try {
          const root = requireMetaRoot(resolveRoot(g.root));
          const event = await recordEvent({
            root,
            waveId: opts.wave,
            kind: opts.kind as WaveEvent["kind"],
            errorCode: opts.errorCode,
            paths: opts.paths?.split(",").map((s) => s.trim()).filter(Boolean),
            note: opts.note,
            fromCliJson: opts.fromCliJson,
          });
          printResult(Boolean(g.json), { event, message: "event recorded" });
        } catch (e) {
          process.exitCode = handleError(e, Boolean(g.json));
        }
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
        const g = program.opts() as { root?: string; json?: boolean };
        try {
          const root = requireMetaRoot(resolveRoot(g.root));
          const pb = await promoteProposal({
            root,
            proposalId: opts.proposal,
            playbookId: opts.playbookId,
            promotedBy: opts.promotedBy,
            priority: Number(opts.priority ?? 100),
          });
          printResult(Boolean(g.json), { playbook: pb, message: `promoted ${pb.playbook_id}` });
        } catch (e) {
          process.exitCode = handleError(e, Boolean(g.json));
        }
      },
    );

  program
    .command("reject")
    .requiredOption("--proposal <id>", "proposal id")
    .option("--reason <text>", "reason")
    .action(async (opts: { proposal: string; reason?: string }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const pr = await rejectProposal({
          root,
          proposalId: opts.proposal,
          reason: opts.reason,
        });
        printResult(Boolean(g.json), { proposal: pr, message: `rejected ${pr.proposal_id}` });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  const playbook = program.command("playbook").description("Playbook ops");
  playbook
    .command("list")
    .action(() => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        printResult(Boolean(g.json), { playbooks: listPlaybooks(root) });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });
  playbook
    .command("retire")
    .requiredOption("--id <id>", "playbook id")
    .action(async (opts: { id: string }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const pb = await retirePlaybook(root, opts.id);
        printResult(Boolean(g.json), { playbook: pb });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  const stats = program.command("stats").description("Stats");
  stats
    .command("show")
    .action(() => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        printResult(Boolean(g.json), { stats: readStatsGlobal(root) });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });
  stats
    .command("rebuild")
    .action(async () => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const s = await rebuildStats(root);
        printResult(Boolean(g.json), { stats: s, message: "rebuilt" });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  program
    .command("validate")
    .option("--wave <id>", "limit to wave")
    .option("--strict", "strict mode", false)
    .action((opts: { wave?: string; strict?: boolean }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        if (opts.strict) {
          const issues = assertValidate(root, {
            waveId: opts.wave,
            strict: true,
          });
          printResult(Boolean(g.json), { issues, message: "ok" });
        } else {
          const issues = validateMeta(root, {
            waveId: opts.wave,
            strict: false,
          });
          const errors = issues.filter((i) => i.level === "error");
          if (errors.length) {
            throw new MetaError(
              "VALIDATE_FAILED",
              errors.map((e) => e.message).join("; "),
              issues,
            );
          }
          printResult(Boolean(g.json), { issues, message: "ok" });
        }
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  const briefCmd = program.command("brief").description("Brief ops");
  briefCmd
    .command("show")
    .requiredOption("--id <id>", "brief id")
    .action((opts: { id: string }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const b = readBrief(root, opts.id);
        if (!b) throw new MetaError("BRIEF_MISSING", `brief ${opts.id}`);
        printResult(Boolean(g.json), { brief: b });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
    });

  program
    .command("propose")
    .description("Re-run proposal rules for a closed wave")
    .requiredOption("--wave <id>", "wave id")
    .action(async (opts: { wave: string }) => {
      const g = program.opts() as { root?: string; json?: boolean };
      try {
        const root = requireMetaRoot(resolveRoot(g.root));
        const w = readWave(root, opts.wave);
        if (!w) throw new MetaError("WAVE_NOT_FOUND", opts.wave);
        const { listOutcomes } = await import("./board.js");
        const { runProposalRules } = await import("./proposals.js");
        const outcomes = listOutcomes(root).filter((o) => o.wave_id === opts.wave);
        const ids = await runProposalRules(root, w, outcomes);
        printResult(Boolean(g.json), { proposal_ids: ids });
      } catch (e) {
        process.exitCode = handleError(e, Boolean(g.json));
      }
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
