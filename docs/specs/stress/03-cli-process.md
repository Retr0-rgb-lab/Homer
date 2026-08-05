# Process CLI Harness — Spec v1.1

---

## 摘要

Agent 真实调用是 **子进程** 执行 `homer`，不是 vitest 内 `runCli()`。本模块规定 process-level harness 与对照测试。

## 1. 启动方式（锁定）

优先顺序：

1. `node <repo>/bin/homer.js ...`（dev，依赖 dist 已 build）  
2. 或 `node <repo>/dist/cli.js ...` 若 bin 仅 re-export  

测试前：`npm run build` 成功。

全局参数必须支持：

```text
node bin/homer.js --root <abs-repo-root> [--json] <command> ...
```

- `cwd` 可设为 **非** repo 根，仅靠 `--root` 定位（模拟 agent 工作目录混乱）。  
- 退出码：0/1/2/3/4 与 `05-cli.md` 一致。  
- `--json` 时 stdout 为单行或多行 JSON；至少一行含 `ok` 字段（失败时含 `code`）。

## 2. Helper 契约

```ts
// tests/helpers/spawn-homer.ts
export async function spawnHomer(args: string[], opts: {
  root: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{ exitCode: number; stdout: string; stderr: string }>;
```

- 使用 `child_process.spawn` / `execFile`，**非** shell 拼接用户路径（防注入）。  
- timeout 默认 30s，超时 kill 且测试失败。  

```js
// scripts/stress/cli-harness.mjs
// node scripts/stress/cli-harness.mjs --root DIR --json -- claim --paths src/a.ts --owner o
// exit = child exit code
```

## 3. 必测对照矩阵

| 场景 | 参数 | 期望 exit | 期望 code（json） |
|------|------|-----------|-------------------|
| version | `version` | 0 | — |
| status unfrozen | fixture evil-unfrozen | **0** | 输出含 UNFROZEN 或 current 为空；进程正常结束 |
| claim unfrozen | claim | 4 | UNFROZEN |
| claim overlap | evil-overlap + 第二 claim | 4 | CLAIM_CONFLICT |
| gate missing evidence | evil-fake-tests | 1 | EVIDENCE_* / ACCEPTANCE_* |
| gate green | 构造合法 | 0 | — |
| init hosts | temp empty | 0 | 技能路径存在 |

至少 **5** 条 vitest 用例调用 `spawnHomer`（`tests/stress/process-cli.test.ts`）。

## 4. 与 in-process 对照

同 fixture、同参数序列：

```text
runCli(argv, { cwd: root }) 的 exitCode
  === spawnHomer(argv, { root }).exitCode
```

覆盖：version、claim conflict、gate fail 三类。

## 5. run-wave 脚本

```text
scripts/stress/run-wave.mjs --root <dir>
```

步骤（确定性，无 LLM）：

1. 若无 `.homer`，`init --hosts grok,kimi`  
2. 写入合法 draft（或用 fixture green-wave）  
3. `freeze`  
4. `claim` src/** + `claim` tests/**（两 owner）  
5. 写两个 `return.json`（acceptance 方案 A'）  
6. `gate` ×2  
7. `status` 断言无 active  

exit 0 仅当全过。供本地与 CI `npm run stress:wave`。

## 6. 验收

- [ ] `spawn-homer.ts` 存在且被 process-cli 测试使用  
- [ ] build 后子进程 version 为 0  
- [ ] 至少 1 个 cwd≠root 的成功用例  
- [ ] run-wave.mjs 文档写在 `scripts/stress/README.md`  

## 7. 不在范围

- 全局 npm link 安装路径矩阵  
- 交互式 TTY  

## 8. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：status unfrozen 锁定 exit 0 |
