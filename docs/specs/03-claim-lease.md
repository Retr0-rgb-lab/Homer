# Module 03 — Claim & Path Lease — Spec v1.2

> 日期: 2026-08-05  
> 关联: schemas/claim.schema.json  
> Suite S: 同 root 多进程 claim 互斥纳入 v1 must  

---

## 摘要

Claim 是对路径集合的原子租约（lease）。仅当与其它 **active 且 contract_version===current** 的 claims 路径不冲突时允许创建，从而支持安全 fan-out。

## 1. Claim 对象

文件：`.homer/claims/<claim-id>.json`

| 字段 | 类型 | 说明 |
|------|------|------|
| `schema_version` | 1 | |
| `id` | string | uuid 或 `claim-`+slug；唯一 |
| `contract_version` | string | 必须等于创建时的 current.version |
| `allowed_paths` | string[] | glob，非空 |
| `forbidden_paths` | string[] | 合并 L1.forbidden 与用户额外禁写 |
| `status` | enum | `active` \| `completed` \| `failed` \| `released` |
| `owner` | string | 会话/agent 标识 |
| `created_at` | string | ISO |
| `updated_at` | string | ISO |
| `note` | string | optional；supersede 时写原因 |
| `release_reason` | string | optional；如 `contract_superseded` |

v1 **只有 active 占用 lease**；`completed|failed|released` 不占用。  
额外：仅当 `claim.contract_version === current.version` 时 active 才参与冲突检测（防御性双条件；freeze 已 supersede 后通常无跨版本 active）。

## 2. 路径匹配（glob）

- 使用 picomatch/minimatch，选项 `{ dot: true }`。  
- 路径一律相对仓库根、POSIX、去前导 `./`，比较前统一 `/`。

### 2.1 冲突算法（规范，v1 冻结）

**术语 — 模式分类：**

- `GLOBSTAR_ALL`：`**` / `**/*` / `**/**`  
- `DIR_PREFIX`：以 `/**` 结尾（如 `src/**`）→ 前缀 `src`（无尾 `/` 存储比较时再拼）  
- `LITERAL`：无 `*` `?` `[` 元字符  
- `OTHER`：其余（含 `*.ts`、`src/**/*.ts`）

**conflictsPattern(P, Q)** — 单模式对（对称）：

1. 若 P 或 Q 为 `GLOBSTAR_ALL` → true  
2. 若两者皆 `LITERAL` → P === Q  
3. 若一 `LITERAL` 一 `DIR_PREFIX` → literal === prefix 或 literal 以 `prefix + '/'` 开头  
4. 若两者皆 `DIR_PREFIX` → 一前缀是另一前缀的前缀（含相等）（`src/**` vs `src/foo/**` → true；`src/a/**` vs `src/b/**` → false）  
5. 若一 `LITERAL` 一 `OTHER` → `match(OTHER, LITERAL)`  
6. 若涉及 `OTHER` 且未落入 5：v1 **保守** → true（宁可误拒并行，不可漏检）  
   - 两 `OTHER`：规范化字符串相等 → true，否则 → true（保守）

**conflicts(A[], B[])**：存在 a∈A, b∈B 使 `conflictsPattern(a,b)`。

**最小黄金向量（实现必须全绿；可增不可减）**

| # | A | B | 冲突 |
|---|---|---|------|
| a | `src/foo.ts` | `src/foo.ts` | Y |
| b | `src/foo.ts` | `src/**` | Y |
| c | `src/a/**` | `src/b/**` | N |
| d | `src/**` | `tests/**` | N |
| e | `package-lock.json` | `package-lock.json` | Y |
| f | `**/*` | `x` | Y |
| g | `src/**` | `src/foo/**` | Y |
| h | `src/foo.ts` | `tests/**` | N |
| i | `foo` | `foo/**` | Y |
| j | `*.ts` | `src/a.ts` | Y（OTHER+LITERAL） |
| k | `src/**/*.ts` | `src/**/*.js` | Y（v1 保守 OTHER） |
| l | `src/**/*.ts` | `src/**/*.ts` | Y |

> 注：k 的保守 true 是有意的；v1 不保证精细扩展名拆分并行。

### 2.2 single_owner_paths

定义 claim **触及** single_owner 模式 S：当 `conflicts(claim.allowed_paths, [S])` 为 true。

对每个被本 claim 触及的 S∈L1.single_owner_paths：

- 若存在其它 **active 且 contract_version===current** 的 claim 也触及同一 S → **拒绝**（`SINGLE_OWNER_CONFLICT`）。

### 2.3 子集 / 禁区检查

**covers(H, G)** — H 是否覆盖 claim 模式 G（G 可写范围不得宽于 H）：

1. H 为 `GLOBSTAR_ALL` → true  
2. 两者 `LITERAL` → H === G  
3. H 为 `DIR_PREFIX`，G 为 `LITERAL` → G 等于 H 前缀或在其下  
4. H 为 `DIR_PREFIX`，G 为 `DIR_PREFIX` → G 的前缀 === H 前缀或 G 前缀在 H 前缀下（`src/**` covers `src/foo/**`；反向 false）  
5. H 为 `LITERAL`，G 非同字面量 → false  
6. 其它 → false（v1 不认复杂 OTHER 作为 H 去覆盖；claim 应使用字面量或 DIR_PREFIX）

创建时对每个 G∈claim.allowed：

- 存在 H∈L1.allowed 使 `covers(H,G)`  
- 对每个 F∈L1.forbidden ∪ claim 额外 forbidden：`conflictsPattern(G,F)` 必须为 **false**

### 2.4 budget.max_claims（v1 强制）

若 L1.budget.max_claims 为数字：创建前统计 active∧current 的 claim 数，若 `count >= max_claims` → 拒绝（`BUDGET_EXCEEDED`，退出码 4）。  
未设置 budget 则不限制。

## 3. 命令语义

### 3.1 `homer claim`

输入：`--paths` 列表或 JSON 文件、`--owner`、可选 `--id`。

步骤：

1. 要求 current 已 freeze（否则退出 4，`UNFROZEN`）。  
2. 解析 paths；`forbidden_paths` = unique(L1.forbidden ∪ 用户额外 forbidden)。  
3. 若指定 `--id` 且文件已存在 → 4，`CLAIM_EXISTS`；未指定则生成 `claim-` + uuid。  
4. `budget.max_claims` 检查（§2.4）。  
5. 子集 / forbidden 相交检查（§2.3）。  
6. 与所有 active∧current claims 跑 §2.1 冲突。  
7. single_owner（§2.2）。  
8. **互斥（v1 must，Suite S / 并发安全）：** 在同 `root` 上，对「读取 active∧current → 冲突/budget/single_owner 检查 → 落盘 claim」整段持有互斥（目录锁 `.homer/claims/.lock`、或等价 CAS/O_EXCL 预留；库名不绑定）。不得仅依赖「单进程内顺序调用」假设。  
9. write-temp + rename：`status=active`，`contract_version=current.version`；释放互斥。  

### 3.2 `homer release`

```text
homer release <claim-id> [--status released|failed]
```

- 默认 status=`released`。  
- **幂等**：已为 `released|completed|failed` 再 release → 退出 0，**不改 status**（可刷新 `updated_at`）。  

### 3.3 完成态（锁定）

- **禁止** `homer claim --complete`（不在 v1 CLI 面）。  
- `homer gate --claim <id>` **成功后必须**将 claim 标为 `status=completed` 并更新 `updated_at`。  
- 中途放弃：`homer release`。  

## 4. 验收

- [ ] 黄金向量 a–l 全绿  
- [ ] 重叠 claim 被拒  
- [ ] single_owner 双占被拒  
- [ ] 未 freeze 时 claim 被拒  
- [ ] max_claims 达上限 claim 失败  
- [ ] freeze v002 后旧 claim released，同路径可再 claim  
- [ ] CLAIM_EXISTS 行为正确  

## 5. 不在范围

- 分布式锁服务 / 跨机器 lease  
- v1 精细 OTHER×OTHER 扩展名并行（保守冲突）  

> **变更（v1.2 / Suite S）：** 同 root 多进程 `claim` 的互斥由 §3.1 步骤 8 **纳入 v1 must**；不再将「双终端 race 双 active」列为可接受已知限制。

## 6. 版本变更

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
| v1.1 | Oracle：冲突算法 a–l、covers、budget、完成态、supersede 兼容 |
| v1.2 | Suite S Oracle：claim 创建路径互斥为 v1 must |