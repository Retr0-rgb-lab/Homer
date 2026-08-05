import { existsSync, readFileSync } from "node:fs";
import { readWave, writeWave } from "./board.js";
import { MetaError } from "./errors.js";
import type { WaveEvent } from "./types.js";

export async function recordEvent(opts: {
  root: string;
  waveId: string;
  kind: WaveEvent["kind"];
  errorCode?: string;
  paths?: string[];
  note?: string;
  fromCliJson?: string;
}): Promise<WaveEvent> {
  const wave = readWave(opts.root, opts.waveId);
  if (!wave) {
    throw new MetaError("WAVE_NOT_FOUND", `wave ${opts.waveId} not found`);
  }
  if (wave.status !== "open") {
    throw new MetaError(
      "WAVE_NOT_OPEN",
      `wave ${opts.waveId} is ${wave.status}`,
    );
  }

  let error_code = opts.errorCode;
  if (opts.fromCliJson !== undefined) {
    const text =
      opts.fromCliJson === "-"
        ? readFileSync(0, "utf8")
        : existsSync(opts.fromCliJson)
          ? readFileSync(opts.fromCliJson, "utf8")
          : opts.fromCliJson;
    try {
      const j = JSON.parse(text) as { code?: string };
      if (j.code) error_code = error_code ?? j.code;
    } catch (e) {
      throw new MetaError("HOMER_CLI_JSON_INVALID", "invalid JSON", e);
    }
  }

  const event: WaveEvent = {
    at: new Date().toISOString(),
    kind: opts.kind,
    error_code,
    paths: opts.paths,
    note: opts.note,
  };

  const events = [...(wave.events ?? []), event];
  let notes = wave.dispatch_log.lease_conflict_notes ?? 0;
  if (opts.kind === "lease_conflict") {
    notes += 1;
  }

  await writeWave(opts.root, {
    ...wave,
    events,
    dispatch_log: {
      ...wave.dispatch_log,
      lease_conflict_notes: notes,
    },
  });

  return event;
}
