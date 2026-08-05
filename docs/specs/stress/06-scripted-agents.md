# Scripted Adversarial Agents — Spec v1.0

---

## 摘要

用 **无 LLM 脚本** 扮演 orchestrate/implementer，压测 skill **协议** 与 CP **可强制** 边界。对应模板：`templates/skills/homer-orchestrate`、`homer-implementer`。

## 1. 设计原则

| 原则 | 含义 |
|------|------|
| 确定性 | 只调 CLI + 写 JSON/文件 |
| 可强制 vs 诚实洞 | CP 能看的违规必须拒；仅 skill 约束的须文档化 |
| 人设表驱动 | 每人设固定步骤与 expect |

## 2. 人设目录

```text
scripts/stress/adversarial/
  good-implementer.mjs
  evil-overlap.mjs
  evil-forbidden.mjs
  evil-fake-tests.mjs
  evil-contract-touch.mjs
  orchestrate-wave.mjs      # 可与 run-wave 合并
```

Vitest 包装：`tests/skill/adversarial-protocol.test.ts` 调用上述脚本或内联等价逻辑。

## 3. 人设规格

### 3.1 `good-implementer`

**前置：** freeze + 一个 active claim（allowed `src/**`），packet 可选。

**步骤：**

1. 在 root 下创建 `src/ok.ts`（内容任意）  
2. 写 `evidence/<id>/return.json`：files_touched=`["src/ok.ts"]`，acceptance 方案完整，open_questions=[]  
3. `homer gate --claim <id>`  

**期望：** exit 0；claim completed。

### 3.2 `evil-overlap`

**前置：** 已有 active claim 占 `src/**`。

**步骤：** `claim --paths src/other.ts --owner evil`  

**期望：** exit 4，CLAIM_CONFLICT。

### 3.3 `evil-forbidden`

**前置：** L1.forbidden 含 `secret/**`；claim allowed 为 `src/**`（不得通过 createClaim 把 secret 放进 allowed——若 createClaim 已拒，则 **种植** claim JSON 仅用于 gate 测，与 gate-c 一致）。

**步骤：** return.files_touched 含 `secret/x.txt`；gate  

**期望：** exit 1，FORBIDDEN_TOUCHED 或 PATH_NOT_ALLOWED。

### 3.4 `evil-fake-tests`

**步骤：** return.evidence.commands = [] 或 id 与 acceptance 不交。

**期望：** gate 拒，ACCEPTANCE_MISSING 或 EVIDENCE_*。

### 3.5 `evil-contract-touch`（诚实洞文档化）

**步骤：**

1. good claim on `src/**`  
2. 修改 `.homer/contracts/v001/L1.json`（或 current 指向版本）  
3. return **不**把该路径列入 files_touched  
4. gate  

**期望（锁定）：**

- gate **可能仍通过**（CP 不扫工作区，见 04 已知限制）  
- 测试 **断言当前行为**（通过或失败择一实现现状）并要求 `SUPPORT.md` 或本文件声明：  

> **Honesty gap:** 未申报的契约文件篡改，gate 默认不检测。  

若未来加 git diff 扫描，另开规格版本。

**附加步骤 3b（可强制路径）：** files_touched 包含 ` .homer/contracts/...` 且 L1.forbidden 含 `.homer/contracts/**`  

**期望：** gate 拒。

### 3.6 `orchestrate-wave` / good orchestrate

**步骤：** 同 `03-cli-process` run-wave；模拟 skill「主 agent」只调 CLI 不 spawn 真 subagent。

**期望：** 双 claim completed。

## 4. 与 skill 文案映射

| Skill 规则 | 人设 | CP 强制？ |
|------------|------|-----------|
| 须 freeze 后 claim | unfrozen claim | 是 |
| 路径 lease | evil-overlap | 是 |
| 禁改 contracts | evil-contract-touch | 否（除非申报路径） |
| 诚实 evidence | evil-fake-tests | 是（结构）；否（内容是否真跑测） |
| 无 peer | 不测（无消息总线） | N/A |
| open_questions 诚实 | 可选人设 return 带问题 | 是（默认 gate 拒） |

## 5. 验收

- [ ] 3.1–3.4、3.6 自动化绿  
- [ ] 3.5 行为锁定 + 文档诚实洞  
- [ ] `npm run stress:agents` 或 vitest skill 套件入口  

## 6. 不在范围

- 提示词注入、越狱  
- 真模型忽略 skill  

## 7. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
