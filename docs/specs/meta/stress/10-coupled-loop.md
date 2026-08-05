# Suite MS — Coupled Homer + Meta Loop — Spec v1.0

---

## 摘要

双 binary 纪律环：证明 meta 伴生不破坏 Homer，且真 lease 冲突可进入 M2。

## 1. 场景

| ID | 步骤 | 期望 |
|----|------|------|
| MS-COUPLED-1 | `homer init/freeze/claim` + `homer-meta init/prepare/wave open` + gate 成功 + record-outcome + close | 全 0；report m1/m2/m3；contracts 未被 meta 改写 |
| MS-COUPLED-2 | 两进程 `homer claim` 重叠 path → 失败方 JSON → `record-event lease_conflict` → close | Homer 冲突码；m2.count ≥ 1 |
| MS-COUPLED-3 | gate 失败 → from-cli-json record-outcome → close | failure 进 by_class |
| MS-COUPLED-4 | `homer release` → record-outcome released | gate_result=released |
| MS-COUPLED-5 | **无** `.homer-meta` 时 `homer status/gate` | 与仅 Homer 行为一致（回归） |
| MS-COUPLED-6 | 仅 meta、无 `.homer`/current：prepare OK，wave open fail | **`HOMER_UNFROZEN` exit 4**（**不要**断言 `HOMER_NOT_FOUND`） |
| MS-COUPLED-7 | 脚本：`run-meta-wave.mjs --tmp` 一键环 | CI 可跑；exit 0 |
| MS-COUPLED-8 | gate 成功但 **跳过** record-outcome 就 close | close exit 0；report 中 planned → `skipped`；**不得**计入 `gate_passed`；validate 可 WAVE_EMPTY_CLOSE warn |

## 2. 契约写保护

每个耦合测后 assert：

- `contracts/current.json` mtime/内容未被 meta 命令改变（除本测主动 homer freeze）  
- claim.status 仅因 `homer gate/release` 变化  

## 3. 脚本

```text
scripts/meta-stress/run-meta-wave.mjs --tmp
# prepare → open → (optional dual claim) → synthetic outcomes → close → validate
```

## 4. 验收

- [ ] MS-COUPLED-1..6 must  
- [ ] MS-COUPLED-7 should；MS-COUPLED-8 should  
- [ ] 每测后 `contract_write_violations=0`  
