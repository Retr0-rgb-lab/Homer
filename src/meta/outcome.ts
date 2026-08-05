import { existsSync, readFileSync } from "node:fs";
import {
  readHomerClaim,
  readHomerReturn,
  readWave,
  writeOutcome,
} from "./board.js";
import { MetaError } from "./errors.js";
import { mapErrorCodeToFailureClass } from "./map-error.js";
import type { FailureClass, GateResult, Outcome, RecoveryAction } from "./types.js";

function parseCliJson(raw: string): { code?: string; message?: string } {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    throw new MetaError("HOMER_CLI_JSON_INVALID", "invalid JSON", e);
  }
  if (!obj || typeof obj !== "object") {
    throw new MetaError("HOMER_CLI_JSON_INVALID", "CLI JSON must be object");
  }
  return obj as { code?: string; message?: string };
}

export async function recordOutcome(opts: {
  root: string;
  claimId: string;
  waveId: string;
  gateResult?: GateResult;
  errorCode?: string;
  failureClass?: FailureClass;
  recoveryAction?: RecoveryAction;
  fromHomer?: boolean;
  fromCliJson?: string;
}): Promise<Outcome> {
  const {
    root,
    claimId,
    waveId,
    fromHomer = true,
  } = opts;

  const wave = readWave(root, waveId);
  if (!wave) {
    throw new MetaError("WAVE_NOT_FOUND", `wave ${waveId} not found`);
  }
  if (wave.status !== "open") {
    throw new MetaError(
      "WAVE_NOT_OPEN",
      `wave ${waveId} is ${wave.status}; cannot record outcome`,
    );
  }

  let gate_result = opts.gateResult;
  let error_code = opts.errorCode;
  let failure_class = opts.failureClass;
  let recovery_action = opts.recoveryAction;
  let source: Outcome["source"] = "manual";
  let files_touched: string[] | undefined;
  let open_questions: string[] | undefined;
  let allowed_paths: string[] | undefined;
  let owner: string | undefined;
  let contract_version = wave.contract_version;

  if (opts.fromCliJson !== undefined) {
    const text =
      opts.fromCliJson === "-"
        ? readFileSync(0, "utf8")
        : existsSync(opts.fromCliJson)
          ? readFileSync(opts.fromCliJson, "utf8")
          : opts.fromCliJson;
    const cli = parseCliJson(text);
    if (!cli.code) {
      throw new MetaError(
        "HOMER_CLI_JSON_INVALID",
        "CLI JSON missing code field",
      );
    }
    error_code = error_code ?? cli.code;
    gate_result = gate_result ?? "failed";
    failure_class =
      failure_class ?? mapErrorCodeToFailureClass(error_code);
    source = "from_cli_json";
  }

  if (fromHomer) {
    const claim = readHomerClaim(root, claimId);
    if (!claim) {
      throw new MetaError(
        "HOMER_CLAIM_MISSING",
        `missing .homer/claims/${claimId}.json`,
      );
    }
    owner = typeof claim.owner === "string" ? claim.owner : undefined;
    if (Array.isArray(claim.allowed_paths)) {
      allowed_paths = claim.allowed_paths as string[];
    }
    if (typeof claim.contract_version === "string") {
      contract_version = claim.contract_version;
    }
    const status = claim.status as string | undefined;
    if (!gate_result) {
      if (status === "completed") gate_result = "passed";
      else if (status === "released") gate_result = "released";
      else if (status === "failed") gate_result = "failed";
      else if (status === "active") {
        throw new MetaError(
          "USAGE",
          "claim is active: pass --gate-result or --from-cli-json",
        );
      }
    }
    if (gate_result === "passed" && !recovery_action) {
      recovery_action = "none";
    }
    const ret = readHomerReturn(root, claimId);
    if (ret) {
      if (Array.isArray(ret.files_touched)) {
        files_touched = ret.files_touched as string[];
      }
      if (Array.isArray(ret.open_questions)) {
        open_questions = ret.open_questions as string[];
      }
    }
    if (source === "manual") source = "from_homer";
  }

  if (!gate_result) {
    throw new MetaError("USAGE", "gate-result is required");
  }

  if (gate_result === "failed" && !error_code) {
    throw new MetaError(
      "USAGE",
      "failed outcomes require --error-code or --from-cli-json",
    );
  }

  if (gate_result === "failed" && !failure_class) {
    failure_class = mapErrorCodeToFailureClass(error_code) ?? "other";
  }

  const outcome: Outcome = {
    schema_version: 1,
    claim_id: claimId,
    wave_id: waveId,
    contract_version,
    recorded_at: new Date().toISOString(),
    gate_result,
    failure_class,
    error_code,
    files_touched,
    open_questions,
    allowed_paths,
    owner,
    recovery_action,
    source,
  };

  await writeOutcome(root, outcome);
  return outcome;
}
