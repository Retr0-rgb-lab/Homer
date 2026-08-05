/**
 * Suite MS — Wave lifecycle (MS-LIFE-1..3,5,7,9,10)
 * Spec: docs/specs/meta/stress/06-lifecycle.md v1.1
 *
 * Prefer domain APIs for speed; spawn CLI for at least LIFE-1 and LIFE-3.
 */
import { describe, expect, it } from "vitest";
import { closeWave, openWave } from "../../src/meta/wave.js";
import { recordEvent } from "../../src/meta/events.js";
import { validateMeta, assertValidate } from "../../src/meta/validate.js";
import { writeOutcome } from "../../src/meta/board.js";
import { MetaError } from "../../src/meta/errors.js";
import type { Outcome } from "../../src/meta/types.js";
import {
  seedMetaBoard,
  seedHomerCurrent,
  tempMetaRoot,
} from "../helpers/meta-board.js";
import { spawnMeta, parseMetaJson } from "../helpers/spawn-homer-meta.js";
import { initMeta } from "../../src/meta/init.js";
import { prepareBrief } from "../../src/meta/brief.js";

describe("Suite MS lifecycle (MS-LIFE)", () => {
  it("MS-LIFE-1: close then record-outcome → exit 4 WAVE_NOT_OPEN (spawn)", async () => {
    const { root, waveId, briefId } = await seedMetaBoard({
      claimId: "c1",
      claimStatus: "completed",
      openWave: true,
      waveId: "w001",
    });
    expect(waveId).toBe("w001");
    expect(briefId).toBe("b1");

    const close = await spawnMeta(
      ["wave", "close", "--id", "w001", "--json"],
      { root },
    );
    expect(close.exitCode).toBe(0);

    const late = await spawnMeta(
      [
        "record-outcome",
        "--claim",
        "c1",
        "--wave",
        "w001",
        "--json",
      ],
      { root },
    );
    expect(late.exitCode).toBe(4);
    const j = parseMetaJson(late.stdout);
    expect(j.ok).toBe(false);
    expect(j.code).toBe("WAVE_NOT_OPEN");
  });

  it("MS-LIFE-2: close then record-event → WAVE_NOT_OPEN (domain)", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c1",
      openWave: true,
      waveId: "w001",
    });
    await closeWave({ root, waveId: waveId! });
    await expect(
      recordEvent({
        root,
        waveId: waveId!,
        kind: "lease_conflict",
        errorCode: "CLAIM_CONFLICT",
      }),
    ).rejects.toMatchObject({ code: "WAVE_NOT_OPEN" });
  });

  it("MS-LIFE-3: double close → second WAVE_NOT_OPEN (spawn)", async () => {
    const { root } = await seedMetaBoard({
      claimId: "c1",
      openWave: true,
      waveId: "w001",
    });

    const first = await spawnMeta(
      ["wave", "close", "--id", "w001", "--json"],
      { root },
    );
    expect(first.exitCode).toBe(0);
    const j1 = parseMetaJson(first.stdout);
    expect(j1.ok).toBe(true);
    expect(j1.status).toBe("closed");

    const second = await spawnMeta(
      ["wave", "close", "--id", "w001", "--json"],
      { root },
    );
    expect(second.exitCode).toBe(4);
    const j2 = parseMetaJson(second.stdout);
    expect(j2.ok).toBe(false);
    expect(j2.code).toBe("WAVE_NOT_OPEN");
  });

  it("MS-LIFE-5: serial open w001 + w002; validate warns MULTI_OPEN_WAVES", async () => {
    const { root, briefId } = await seedMetaBoard({
      openWave: true,
      waveId: "w001",
      briefId: "b1",
    });
    await openWave({
      root,
      waveId: "w002",
      briefId,
      claims: [],
      dispatchLog: {
        decomposition_summary: "second open",
        parallel_groups: [],
      },
    });

    const issues = validateMeta(root);
    const multi = issues.find((i) => i.code === "MULTI_OPEN_WAVES");
    expect(multi).toBeDefined();
    expect(multi!.level).toBe("warn");
    expect(issues.filter((i) => i.level === "error")).toHaveLength(0);
  });

  it("MS-LIFE-7: empty close (planned, no outcome) → close 0; warn; strict fails", async () => {
    const { root, waveId } = await seedMetaBoard({
      claimId: "c-empty",
      claimStatus: "completed",
      openWave: true,
      waveId: "w-empty",
    });

    // close without any record-outcome
    const closed = await closeWave({ root, waveId: waveId! });
    expect(closed.wave.status).toBe("closed");

    const issues = validateMeta(root);
    const empty = issues.find((i) => i.code === "WAVE_EMPTY_CLOSE");
    expect(empty).toBeDefined();
    expect(empty!.level).toBe("warn");

    const strictIssues = validateMeta(root, { strict: true });
    const strictEmpty = strictIssues.find((i) => i.code === "WAVE_EMPTY_CLOSE");
    expect(strictEmpty?.level).toBe("error");
    expect(() => assertValidate(root, { strict: true })).toThrow(MetaError);
    try {
      assertValidate(root, { strict: true });
      expect.unreachable("assertValidate should throw");
    } catch (e) {
      expect(e).toBeInstanceOf(MetaError);
      expect(e).toMatchObject({ code: "VALIDATE_FAILED" });
    }
  });

  it("MS-LIFE-9: WAVE_EXISTS on duplicate open same id", async () => {
    const { root, briefId } = await seedMetaBoard({
      openWave: true,
      waveId: "w001",
    });
    await expect(
      openWave({
        root,
        waveId: "w001",
        briefId,
        claims: [],
        dispatchLog: {
          decomposition_summary: "dup",
          parallel_groups: [],
        },
      }),
    ).rejects.toMatchObject({ code: "WAVE_EXISTS" });

    // also via spawn (exit 4)
    const r = await spawnMeta(
      [
        "wave",
        "open",
        "--id",
        "w001",
        "--brief-id",
        briefId,
        "--json",
      ],
      { root },
    );
    expect(r.exitCode).toBe(4);
    expect(parseMetaJson(r.stdout).code).toBe("WAVE_EXISTS");
  });

  it("MS-LIFE-10: orphan outcome (no wave file) → WAVE_ORPHAN_OUTCOME", async () => {
    const root = tempMetaRoot();
    seedHomerCurrent(root);
    await initMeta({ root });
    await prepareBrief({ root, briefId: "b1" });

    const orphan: Outcome = {
      schema_version: 1,
      claim_id: "orphan",
      wave_id: "w-missing",
      contract_version: "v001",
      recorded_at: new Date().toISOString(),
      gate_result: "passed",
    };
    await writeOutcome(root, orphan);

    const issues = validateMeta(root);
    expect(issues.some((i) => i.code === "WAVE_ORPHAN_OUTCOME")).toBe(true);
    expect(
      issues.find((i) => i.code === "WAVE_ORPHAN_OUTCOME")?.level,
    ).toBe("error");
  });
});
