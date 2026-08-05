/**
 * Shared board helpers for integration / stress tests.
 * Extracted from gate-c patterns (writeDraft / freeze / claim / goodReturn).
 */
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../../src/cli.js";
import type { Claim, L1, ReturnPacket } from "../../src/types.js";

export const GOOD_L0 = `# L0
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

/** Default L1 used by most evil fixtures (multi-acc allowed outside green-wave). */
export function makeL1(overrides: Partial<L1> = {}): L1 {
  return {
    schema_version: 1,
    version: "v001",
    title: "Test fixture",
    interfaces: [],
    acceptance: [
      { id: "acc-1", command: "npm test", expect: { exit_code: 0 } },
    ],
    allowed_paths: ["src/**", "tests/**"],
    forbidden_paths: [".homer/contracts/**", "secrets/**"],
    single_owner_paths: [],
    ...overrides,
  };
}

/** Green-wave / run-wave L1: single acceptance id (scheme A'). */
export function makeGreenWaveL1(overrides: Partial<L1> = {}): L1 {
  return makeL1({
    title: "Green wave 2-claim",
    acceptance: [
      { id: "acc-all", command: "echo ok", expect: { exit_code: 0 } },
    ],
    allowed_paths: ["src/**", "tests/**"],
    forbidden_paths: [".homer/contracts/**"],
    single_owner_paths: [],
    ...overrides,
  });
}

export function captureIo() {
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

export async function writeDraft(
  root: string,
  l1?: Partial<L1>,
  opts?: { l0?: string; useGreenWave?: boolean },
): Promise<void> {
  const d = join(root, ".homer", "contracts", "_draft");
  await mkdir(d, { recursive: true });
  await mkdir(join(root, ".homer", "claims"), { recursive: true });
  await mkdir(join(root, ".homer", "evidence"), { recursive: true });
  await writeFile(join(d, "L0.md"), opts?.l0 ?? GOOD_L0, "utf8");
  const body = opts?.useGreenWave
    ? makeGreenWaveL1(l1)
    : makeL1(l1);
  await writeFile(join(d, "L1.json"), JSON.stringify(body, null, 2), "utf8");
}

export function goodReturn(
  claimId: string,
  overrides: Partial<ReturnPacket> = {},
): ReturnPacket {
  return {
    schema_version: 1,
    claim_id: claimId,
    contract_version: "v001",
    files_touched: ["src/foo.ts"],
    evidence: {
      commands: [
        {
          id: "acc-1",
          command: "npm test",
          exit_code: 0,
          logged_at: "2026-08-05T00:00:00.000Z",
        },
      ],
    },
    decisions: [],
    open_questions: [],
    ...overrides,
  };
}

/** Return packet for green-wave claims (acc-all only). */
export function greenWaveReturn(
  claimId: string,
  filesTouched: string[],
  overrides: Partial<ReturnPacket> = {},
): ReturnPacket {
  return goodReturn(claimId, {
    files_touched: filesTouched,
    evidence: {
      commands: [
        {
          id: "acc-all",
          command: "echo ok",
          exit_code: 0,
          logged_at: "2026-08-05T00:00:00.000Z",
        },
      ],
    },
    ...overrides,
  });
}

export async function writeReturn(
  root: string,
  claimId: string,
  ret: ReturnPacket,
): Promise<void> {
  const dir = join(root, ".homer", "evidence", claimId);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "return.json"), JSON.stringify(ret, null, 2), "utf8");
}

export async function freezeCli(
  root: string,
  approvedBy = "human",
): Promise<void> {
  const { io } = captureIo();
  const code = await runCli(["freeze", "--approved-by", approvedBy], {
    cwd: root,
    io,
  });
  if (code !== 0) {
    throw new Error(`freeze failed with exit ${code}`);
  }
}

export async function claimCli(
  root: string,
  opts: { paths: string; owner: string; id: string },
): Promise<number> {
  const { io } = captureIo();
  return runCli(
    ["claim", "--paths", opts.paths, "--owner", opts.owner, "--id", opts.id],
    { cwd: root, io },
  );
}

export async function readClaimFile(
  root: string,
  id: string,
): Promise<Claim> {
  return JSON.parse(
    await readFile(join(root, ".homer", "claims", `${id}.json`), "utf8"),
  ) as Claim;
}
