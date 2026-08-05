# Suite MS — Wave Lifecycle — Spec v1.0

---

## 摘要

锁定 wave 生命周期边界：晚到写入、多 open、双 close、空关、set-claims。

## 1. 场景

| ID | 步骤 | 期望 |
|----|------|------|
| MS-LIFE-1 | close 后 `record-outcome` | exit 4 `WAVE_NOT_OPEN` |
| MS-LIFE-2 | close 后 `record-event` | exit 4 `WAVE_NOT_OPEN` |
| MS-LIFE-3 | close 两次 | 第二次非 0 `WAVE_NOT_OPEN` |
| MS-LIFE-4 | abort close | status=`aborted`；**仍写出**完整 shape 的 `*.report.json`；exit 0 |
| MS-LIFE-5 | 串行 open w001 与 w002 | 允许；validate 默认 **warn** `MULTI_OPEN_WAVES` |
| MS-LIFE-6 | validate --strict 多 open | **error** `MULTI_OPEN_WAVES` |
| MS-LIFE-7 | planned 无 outcome + close（非 abort） | **close exit 0**；随后 `validate` → **warn** `WAVE_EMPTY_CLOSE`；`--strict` → 非 0 |
| MS-LIFE-8 | set-claims --merge 后 planned 并集 | 与 CLI 语义一致 |
| MS-LIFE-9 | WAVE_EXISTS 重复 open 同 id | exit 4 |
| MS-LIFE-10 | orphan outcome（无 wave 文件） | validate `WAVE_ORPHAN_OUTCOME` |

## 2. 状态机复习

```text
open → closed | aborted
禁止 reopen 同 id
```

## 3. 验收

- [ ] MS-LIFE-1..3,5,7,9,10 must（**优先 spawn CLI**；勿仅 re-import Meta-C 单元）  
- [ ] 与 Meta-C E4/E5 不矛盾（可复用 asserter）  
