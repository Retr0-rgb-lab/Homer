# Stress Fixtures — Spec v1.1

---

## 摘要

规范磁盘 fixture：可复制到临时目录的完整或半完整 `.homer/` 树，供 Gate C 重构、stress、脚本 harness 共用。

## 1. 根路径

```text
tests/fixtures/boards/<fixture-id>/
```

复制规则：`loadFixture(name) → { root: tempDir }`，将 `boards/<name>/` **内容**拷入 temp（或拷入 temp 后保证 `root` 为含 `.homer` 的仓库根）。

## 2. 必备 fixture 目录

| fixture-id | 初始状态 | 用于 |
|------------|----------|------|
| `evil-forbidden` | frozen + active claim + return 含 forbidden 路径 | gate FORBIDDEN / PATH |
| `evil-overlap-claim` | frozen + 一个 active 占 `src/**` | 第二 claim 冲突 |
| `evil-unfrozen` | 有 `.homer` 但无 current / 未 freeze | claim/gate UNFROZEN |
| `evil-stale-version` | current=v002，evidence/claim 仍 v001 或已 supersede | gate 拒 |
| `evil-fake-tests` | active claim + return 缺 acceptance / 空 commands | ACCEPTANCE_* / EVIDENCE_* |
| `green-wave-2claim` | frozen；可选预置 0 claim，由测试创建两 claim | 双 claim 全绿 wave |
| `scale-near-budget` | L1.budget.max_claims=3；已有 2 active | 第三 ok，第四 BUDGET |
| `corrupt-claim-json` | claims/x.json 截断或非法 JSON | 不崩溃；明确错误 |

## 3. Fixture 最小文件集

### 3.1 已 freeze 类

```text
.homer/
  config.json
  contracts/current.json
  contracts/v001/L0.md
  contracts/v001/L1.json
  contracts/v001/meta.json
  claims/<id>.json          # 按需
  evidence/<id>/return.json # 按需
```

L0 必须六槽位合法。L1 必须 schema 合法；`allowed_paths` / `forbidden_paths` 与场景匹配。

### 3.2 evil-unfrozen

可有 `_draft/`，**无** `contracts/current.json`（或 current 指向不存在版本——二选一，文档在 fixture README 写明；推荐无 current）。

### 3.3 green-wave-2claim

L1 示例约束：

```json
"allowed_paths": ["src/**", "tests/**"],
"forbidden_paths": [".homer/contracts/**"],
"single_owner_paths": [],
"acceptance": [
  { "id": "acc-src", "command": "echo src" },
  { "id": "acc-tests", "command": "echo tests" }
]
```

测试或 `run-wave` 创建：

- claim-src: `src/**`  
- claim-tests: `tests/**`  

各写 return：`files_touched` 落在本 lease；evidence.commands 覆盖**全局** acceptance 或按 04 规格（gate 使用 **current 全量** acceptance）——实现须与 `04-packet-evidence.md` 一致：

> gate 时每个 L1.acceptance.id 都必须在该 claim 的 evidence 中出现。

因此双 claim 与「gate 校验 **current 全量** acceptance」（见 `04-packet-evidence.md`）易纠缠。

**本规格唯一锁定（方案 A'）：** `green-wave-2claim` / `run-wave` 使用 **同一 L1**，且
`L1.acceptance` **仅一项** `{ "id": "acc-all", "command": "echo ok" }`（或等价）；
每个 claim 的 `return.evidence.commands` **都必须**含恰好一次 `acc-all` 且满足 `expect.exit_code`（默认 0）。
路径分离仍测 lease（`src/**` vs `tests/**`）。

**禁止**在 green-wave 默认 fixture 中使用「每 claim 只报自身一半 acceptance id」——那会与 04 全量规则冲突并导致 FRR>0。

单 claim evil fixture 仍可用多项 acceptance 测 `ACCEPTANCE_MISSING` / dup。
方案「全量多 id + 每 return 填齐全部 id」仅作可选扩展，**非** green-wave 默认。

## 4. 每个 fixture 附带 `manifest.json`

```json
{
  "id": "evil-overlap-claim",
  "description": "One active claim owns src/**",
  "expect": {
    "second_claim_paths": ["src/foo.ts"],
    "exit_code": 4,
    "error_code": "CLAIM_CONFLICT"
  }
}
```

`load-fixture` 可读 manifest 供 harness 断言。

## 5. 辅助 API（实现契约）

```ts
// tests/helpers/load-fixture.ts
export function loadBoardFixture(id: string): {
  root: string;
  manifest: FixtureManifest;
  cleanup: () => void;
};
```

- 使用 `fs.mkdtemp`  
- Windows/POSIX 路径安全  
- 不修改 `tests/fixtures` 源树  

## 6. 与 gate-c.test.ts 关系

允许逐步把 `tests/integration/gate-c.test.ts` 改为 `loadBoardFixture`；行为不得回退。  
Fixture 落地后，07 §2.4 五名 evil **必须**有对应目录。

## 7. 验收

- [ ] 上表 8 个 fixture-id 均存在  
- [ ] 各含合法 manifest  
- [ ] 至少 1 个测试仅通过 load fixture 跑通 evil-overlap  
- [ ] green-wave 使用 acceptance 方案 A'  

## 8. 不在范围

- 真实 git 仓库 history  
- 大型 monorepo 源码树（scale 用空文件占位即可）  

## 9. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿；green-wave acceptance 锁定 A' |
| v1.1 | Oracle：删除方案 A 双锁定表述；仅 A' |
