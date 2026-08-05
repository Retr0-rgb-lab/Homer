# Suite MS — Fixtures — Spec v1.0

---

## 摘要

定义 meta 压测磁盘 fixture：以 `.homer-meta` 为主，可 **叠加** 最小/复用 Suite S 的 `.homer` 播种。

## 1. 布局

```text
tests/fixtures/meta/<fixture-id>/
  manifest.json
  .homer/                 # 可选；缺省由 helper 现写
  .homer-meta/
    config.json
    outcomes/
    waves/
    briefs/
    ...
```

`manifest.json` 示例：

```json
{
  "id": "green-meta-loop",
  "description": "ready for wave close with one passed outcome",
  "requires_homer": true,
  "expect": { "validate_errors": 0 }
}
```

## 2. Fixture 目录（must 实现至少）

| ID | 用途 |
|----|------|
| `green-meta-loop` | open wave + 1 completed claim 可 record-outcome |
| `evil-orphan-outcome` | outcome 指向不存在 wave |
| `corrupt-wave-json` | 截断的 `waves/w001.json` |
| `corrupt-brief-hash` | brief 体与 hash 不一致 |
| `multi-open-waves` | 两个 status=open 的 wave |
| `empty-close-ready` | open wave、planned claims、零 outcomes |
| `prefix-blowup-seed` | 多独特 path 前缀的 outcomes（可生成器脚本） |

## 3. Helper

| Helper | 职责 |
|--------|------|
| `loadMetaFixture(id)` | 拷到 temp root + cleanup |
| `meta-board.ts` | initMeta、prepare、open、写 minimal homer claim |
| 复用 `loadBoardFixture` / `board.ts` | 仅播种 `.homer`，不改 Suite S fixture 语义 |

## 4. 命名

- fixture-id：`kebab-case`  
- 不修改 `tests/fixtures/boards/**` 源树  

## 5. 验收

- [ ] ≥5 套 meta fixtures 可 load  
- [ ] green 路径可跑通 prepare→open→outcome→close  
