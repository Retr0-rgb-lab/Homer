# Concurrency / Race Stress — Spec v1.1

---

## 摘要

压测多 agent **同时 claim** 同一路径时的租约唯一性。这是 multi-agent 编码最现实的控制面风险（TOCTOU）。

## 1. 威胁模型

```text
Agent A: listActive → check conflicts → write claim-a
Agent B: listActive → check conflicts → write claim-b   # 若交错，可能双写
```

规范目标：

- **可观察**：测试能检测「同 path 两个 active」  
- **正确性目标**：实现最终应保证 **lease uniqueness = 1**（允许通过文件锁 / 原子 compare-and-swap 修复）  
- **禁止**：用 `describe.skip` 永久跳过竞态测试且无 issue 链接  

## 2. 场景 S-RACE-1：同 path 多进程

### 2.1 参数

| 参数 | 默认 | 说明 |
|------|------|------|
| N | 8 | 并发进程数 |
| path | `src/race-target.ts` | 字面量路径（L1.allowed 含之） |
| owners | `racer-0`..`racer-N-1` | 互异 |
| ids | `claim-race-0`.. | 互异 |

### 2.2 前置

- 临时 root：init + 合法 L0/L1 freeze  
- L1.allowed 含 `src/**` 或该字面量  
- 无其他 active  

### 2.3 动作

同时启动 N 个子进程（或 `Promise.all` + **独立进程**，禁止仅同线程 async 假装并发）：

```text
homer --root R --json claim --paths src/race-target.ts --owner racer-i --id claim-race-i
```

### 2.4 Oracle（全部必须满足）

扫描 `.homer/claims/*.json`：

1. **Hard：** `status===active && contract_version===current` 且与 `path` 冲突的 claim 数 **== 1**  
   （若 >1 → 测试失败；实现必须按 `03-claim-lease` §3.1 互斥修复，禁止 skip。）  
2. **Hard：** 退出码为 **0** 的进程数 **== 1**  
3. **Hard：** 其余 **N-1** 个进程退出码 **≠ 0**  
4. **Should（JSON）：** 可解析的失败进程 `code === "CLAIM_CONFLICT"`；
   若引入锁忙错误码，须先写入 `05-cli` 稳定枚举后再允许。  

**重试：** CI / `npm run stress:race` **禁止**整场自动重试（0 retries）。
本地调试可用环境变量，但不得作为默认通过条件。

### 2.5 实现交付

- `tests/stress/concurrent-claim.test.ts`  
- `scripts/stress/concurrent-claim.mjs`（可独立复现）  

## 3. 场景 S-RACE-2：不交 path 并行

N=4，paths = `pkg/a/**`, `pkg/b/**`, `pkg/c/**`, `pkg/d/**`（均在 allowed）。

Oracle：

- 4 个 active  
- 4 个 exit 0  

## 4. 场景 S-RACE-3：release 后并发 reclaim

1. 单 claim active 于 path P  
2. release  
3. N=4 并发 claim P  

Oracle：恰好 1 个 active。

## 5. 场景 S-RACE-4：freeze supersede 与 claim 交错（尽力）

较难稳定；作为 **should**：

- 持有 2 active 时 freeze  
- 并行再 claim 旧 path  

Oracle：freeze 后无旧 version active；新 claim 仅 current version。

## 6. 修复要求（若 S-RACE-1 失败）

实现必须在 `createClaim` 路径引入互斥，任选：

- 目录级 `proper-lockfile` / `lockfile` 于 `.homer/claims/.lock`  
- 或原子「预留文件」`O_EXCL` 按 path-hash  

规格不绑定库名，但 **S-RACE-1 必须转绿**。

## 7. 指标

见 `01-metrics.md`：lease_uniqueness、conflict_rejection_rate。

## 8. 验收

- [ ] S-RACE-1 绿（N=8）  
- [ ] S-RACE-2 绿  
- [ ] S-RACE-3 绿  
- [ ] 脚本 `npm run stress:race` 存在  

## 9. 不在范围

- 跨机器分布式锁  
- 故意测 OS 内核调度公平性  

## 10. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿；失败则修 claim 原子性 |
| v1.1 | Oracle：oracle 四条 hard/should；CI 0 retries |
