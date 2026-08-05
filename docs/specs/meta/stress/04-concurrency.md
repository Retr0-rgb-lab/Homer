# Suite MS — Concurrency — Spec v1.0

---

## 摘要

多 **OS 进程** 并发写 `.homer-meta`。目标：暴露/锁定 wave RMW 语义，禁止静默崩溃。

## 1. 硬约束

- 使用 `spawn` 多进程，**禁止**单线程 Promise 假并发当作 race 证据  
- 0 retries（与 S-RACE 一致）  
- 共享同一 `--root` abs path  

## 2. 场景

| ID | 注入 | Oracle |
|----|------|--------|
| MS-RACE-1 | N=8 并行 `record-event --kind lease_conflict` 同 open wave | 全部进程有 exit；`notes` ∈ [1,N]；`m2.count === notes` after close；**允许** notes&lt;N（lost update） |
| MS-RACE-2 | N=4 并行 `record-outcome` 同 claim 不同 error_code | 最终一个 outcome 文件合法 schema；无崩溃 |
| MS-RACE-3 | 双进程同时 `wave close` 同 id | 全部有 exit；禁崩溃/半 JSON；report 可读且 schema 合法。**允许** 0–2 个 exit 0（无锁 RMW，见 `01`§3.2）。**另测串行**二次 close → 必须 4/`WAVE_NOT_OPEN` |
| MS-RACE-4 | 双进程 `promote` 同 proposed id | **硬：** ≤1 active playbook 且 `source_proposal_id` 匹配；proposal 终态 `promoted`。**允许** 双方 exit 0 或一方 4 |
| MS-RACE-5 | 并行 `wave set-claims --merge` | 合法 JSON 数组；无截断；**允许**并集丢更新 |

## 3. 实现 should（跟进产品）

加 wave/promote 互斥后收紧：

| ID | 收紧后 oracle |
|----|----------------|
| MS-RACE-1 | `notes === N` 且 `m2.count === N` |
| MS-RACE-3 | 恰好 1× exit 0，另 1× `WAVE_NOT_OPEN`(4) |
| MS-RACE-4 | 一方成功，另一方 `PROPOSAL_NOT_OPEN` |
| MS-RACE-5 | merge 并集完整 |

升级时 **minor +1** 并同步 `01`§3。

## 4. 脚本

```text
scripts/meta-stress/concurrent-record.mjs --root <tmp> --n 8
```

## 5. 验收

- [ ] MS-RACE-1..3 must  
- [ ] MS-RACE-4..5 should → v1 must 若工期允许  
- [ ] process_crash = 0  
