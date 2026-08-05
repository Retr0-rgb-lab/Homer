# Suite MS — CLI Process — Spec v1.0

> Binary: `bin/homer-meta.js`  
> 对照: Suite S `03-cli-process.md`；Meta-C 已有少量 spawn（`tests/meta/cli-process.test.ts`）  

---

## 摘要

扩展 **真子进程** 覆盖面至全命令矩阵与错误码，避免仅 in-process 掩盖 argv/cwd 问题。

## 1. Harness

```ts
// tests/helpers/spawn-homer-meta.ts
spawnMeta(args: string[], opts?: { cwd?: string; timeoutMs?: number })
// → { code, stdout, stderr }
// 始终: node bin/homer-meta.js ...
// 与 Meta-C / Commander 对齐：子命令后挂全局 option
//   e.g. ["status", "--root", abs, "--json"]
// 另测 cwd≠root + --root
```

前置：`npm run build` 保证 `dist/meta/cli.js` 存在。

## 2. 必测命令矩阵

| 命令 | 期望 happy | 期望 sad |
|------|------------|----------|
| `version` | 0 + version | — |
| `init` | 0，建 `.homer-meta` | — |
| `prepare` | 0 + brief_hash 64hex | 未 init → 3 |
| `wave open` | 0（有 freeze+brief） | 无 freeze → **4** `HOMER_UNFROZEN`（**非** `HOMER_NOT_FOUND`；v1 未使用该码） |
| `wave set-claims` | 0 | closed → 4 |
| `wave close` | 0 | 双 close → 4 |
| `wave show` | 0 | 不存在 → 1 |
| `record-outcome` | 0 | 缺 gate-result active → 2 |
| `record-event` | 0 | closed wave → 4 |
| `promote` / `reject` | 0 | 非 proposed → 4 |
| `stats rebuild` | 0 | 未 init → 3 |
| `validate` | 0 或 1 若有 error | 篡改 hash → 1 |
| `status` | 0 | 未 init → 3 |
| `brief show` | 0 | 缺 brief → 1 |
| `propose` | 0 | 缺 wave → 1 |

## 3. 进程场景 ID

| ID | 步骤 | 期望 |
|----|------|------|
| MS-CLI-1 | version --json | ok true |
| MS-CLI-2 | init + prepare + status | open_waves 字段存在 |
| MS-CLI-3 | cwd≠root，仅 --root 指向板 | 与 cwd=root 同退出码 |
| MS-CLI-4 | open 无 freeze | `code=HOMER_UNFROZEN` 且 **exit 4** |
| MS-CLI-5 | 未 init status | NOT_INITIALIZED exit 3 |
| MS-CLI-6 | validate 在 brief 篡改后 | VALIDATE_FAILED / 非 0 |
| MS-CLI-7 | record-outcome 坏 from-cli-json | HOMER_CLI_JSON_INVALID exit 2 |

## 4. 与 in-process parity（should）

对至少 5 条 sad 路径：`runMetaCli` 与 spawn 的 `code` + `code` 字段一致。

## 5. 验收

- [ ] spawn helper 存在  
- [ ] MS-CLI-1..7 实现  
- [ ] 无 process_crash  
