# Suite MS — Chaos (meta board) — Spec v1.0

---

## 摘要

对 `.homer-meta` 注入 FS 损坏；断言 fail-loud 与 silent_corruption=0。

## 1. 场景

| ID | 注入 | 期望 |
|----|------|------|
| MS-CHAOS-1 | 截断 `waves/w001.json` 半 JSON | status/validate/list 不崩；非 0 或显式 error；不计 open 正常 |
| MS-CHAOS-2 | 截断 `outcomes/c1.json` | validate 或 listOutcomes 可失败；close 不静默造假 M* |
| MS-CHAOS-3 | 删 `briefs/b1.json` 但 wave 仍引用 | validate BRIEF_MISSING / HASH 类 error |
| MS-CHAOS-4 | 篡改 brief 体、保留 brief_hash | BRIEF_HASH_MISMATCH |
| MS-CHAOS-5 | 写入 `waves/.homer-tmp-*` / `*.tmp` 垃圾 | status 忽略 junk；不计入 waves |
| MS-CHAOS-6 | 删 `config.json` | NOT_INITIALIZED 或 SCHEMA 类；exit 3/1 |
| MS-CHAOS-7 | 嵌套：`parent/.homer` + `parent/child/.homer-meta`；从 **child** 调 status/validate（无 `--root` 或 cwd=child） | **产品 must：** exit **3** `ROOT_MISMATCH`。若 `findMetaRepoRoot` 首 marker 即 return 漏检 → **先修 `src/meta/root.ts`**，**禁止** skip |
| MS-CHAOS-8 | 截断 `*.report.json` | show/validate fail-loud |
| MS-CHAOS-9 (should) | `waves/` 下 `.homer-tmp-*` / `*.tmp` | status/list 忽略；不计入 waves |

## 2. 与 Suite S chaos 关系

- **不**重复截断 Homer claim 测 lease；可叠加「Homer 板损坏时 meta prepare 仍可、wave open 失败」一条耦合（见 10）  
- 手法对齐：截断、删指针、tmp 垃圾  

## 3. 验收

- [ ] MS-CHAOS-1..7 must（含 ROOT 产品修复若需要）  
- [ ] MS-CHAOS-8 must；9 should  
- [ ] silent_corruption = 0  
