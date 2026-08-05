# Handoff: Homer + Homer-meta 实战 dogfood

> **给新会话 / 新 agent 用。** 确定性测试已齐；本会话只做**真宿主实战**，不重跑整仓压测除非回归。  
> **日期:** 2026-08-05  
> **分支:** `feat/v1-cli`（已与 `origin/feat/v1-cli` 同步）  
> **HEAD:** `9c18f44` — Suite MS；其前 `391a2a9` — Homer-meta 本体  

---

## 1. 本会话目标

在**真实 coding agent 宿主**（优先 **Grok Build** full）上跑通至少 **1 波**（ ideally **2 波**）Homer + Homer-meta 纪律环，验证：

1. 主 agent 会按 skill 调用 `homer` / `homer-meta`，而不是只在聊天里口头编排  
2. gate 失败路径用 `--from-cli-json` 写入 outcome  
3. close 后有 proposals；人 `promote` 后 **第二次 prepare** 的 brief 含 playbook  
4. meta **不**改写 `.homer/contracts/**`；无 meta 时 Homer 仍可用  

**非目标：** 改 meta 产品语义、再写一套 stress、合 main（除非用户另说）。

---

## 2. 现状（勿重复发明）

| 层 | 状态 | 权威路径 |
|----|------|----------|
| Homer 控制面 | 已实现 + Suite S | `docs/specs/` · `src/` · `tests/stress/` |
| Homer-meta | 已实现 + Meta-C | `docs/specs/meta/` · `src/meta/` · `tests/meta/` |
| Suite MS | 已实现 + CI job | `docs/specs/meta/stress/` · `tests/meta-stress/` |
| 产品共识 | Jointer / 星型 / 人批 L0 / C2 promote | `docs/知识库/产品共识.md` |
| Dogfood 短步骤 | 已有 | `docs/dogfood/meta.md` |
| Skills 模板 | 源 | `templates/skills/homer-orchestrate` · `templates/skills/homer-meta` |

**本地未提交（正常）：** `.homer/` · `.agents/` · `.kimi/` — init 产物，勿当产品源。

**宿主：** Grok = full；Kimi = skills-only（串行 claim）。见 `SUPPORT.md`。

---

## 3. 开场必做（新会话前 5 分钟）

```bash
cd "E:\学习软件\AI\Homer"   # 或本机 clone 路径
git checkout feat/v1-cli
git pull
npm ci
npm run build
npm test -- tests/meta tests/meta-stress   # 可选 sanity；全绿即可跳过长测
node bin/homer.js version
node bin/homer-meta.js version
```

安装技能到本仓（若尚无）：

```bash
node bin/homer.js init --hosts grok,kimi
node bin/homer-meta.js init --with-skills --hosts grok,kimi
```

加载技能：

- **主 agent:** `homer-orchestrate` + **`homer-meta`**（Optional 节）  
- **实现 sub:** `homer-implementer`（**禁止**写 `.homer-meta/**`）

---

## 4. 实战剧本（推荐：小而真）

### 4.1 选题（选一个即可）

- **A. 文档型（最快）：** 给 `README` 或 `docs/dogfood/` 加一小节「Meta 实战记录」，拆 1–2 个 path-disjoint claim。  
- **B. 代码型：** 给 `src/meta/` 或 `tests/meta-stress` 修一个小缺口（例如补 fixture 目录、改一处注释+测），拆 2 claims。  

要求：L0 六槽齐全；L1 有至少 1 条可跑的 `acceptance`（如 `npm test -- tests/meta/hash.test.ts`）。

### 4.2 波 1 — 纪律环（主 agent 执行）

严格顺序（细节见 `docs/dogfood/meta.md`）：

```text
1. homer-meta prepare [--wave-hint "..."]   → 记下 brief_id / brief_hash
2. 写 .homer/contracts/_draft/L0.md + L1.json
3. 【人】批 L0 → homer freeze --approved-by <you>
4. homer-meta wave open --id w-dog01 --brief-id <b> --claims c1[,c2] \
     --decomposition "..." 
   （可选 --parallel '[["c1","c2"]]' 仅路径不交时）
5. 每 claim: homer claim --paths ... --owner ... --id cN
6. 写 cold-start → spawn implementer（Grok 可并行；路径须 lease 不交）
7. implementer 写 return.json → 主侧:
     homer gate --claim cN --json
     · 成功: homer-meta record-outcome --claim cN --wave w-dog01
     · 失败: 保存 gate JSON → record-outcome --gate-result failed \
         --from-cli-json <file> --recovery-action retry_same_claim|...
8. claim 创建冲突: record-event --wave w-dog01 --kind lease_conflict --from-cli-json ...
9. homer-meta wave close --id w-dog01
10. homer-meta validate
11. 读 proposals/；【人】homer-meta promote --proposal <id>
12. homer-meta prepare → 确认 playbooks_applied 含刚 promote 的 id
```

### 4.3 波 2 — 证明「会自我迭代」（强烈建议）

- 再 `prepare` 后起草**下一波** L0（可很小）  
- 在 L0「关键决策 / 将 spawn 谁」里**显式引用** brief 里的 D1/D2/D5 教训  
- 再 freeze → open `w-dog02` → 至少 1 claim → gate → outcome → close  
- 对比：是否避免了波 1 同类失败 / 路径切分是否更干净  

### 4.4 诚实洞（测的时候别误判 bug）

见 `SUPPORT.md` Suite MS：

- claim 仍为 `active` 时，**显式** `--gate-result passed` 在 v1 **允许成功**（假绿诚实洞）。实战应：**gate 成功 → from-homer 默认 completed→passed**；失败必须带 error-code / from-cli-json。  
- 并发 `record-event` 可能 lost update（notes &lt; N）；单线程 dogfood 无妨。

---

## 5. 成功标准（会话结束时勾选）

- [ ] 至少一波：`waves/w-dog01.report.json` 含 `m1_repeat_failure` / `m2_parallel_friction` / `m3_recovery`  
- [ ] 至少一次 `promote`；随后 `prepare` 的 brief 含该 playbook  
- [ ] `homer-meta validate` 无 error（warn 可记录）  
- [ ] 对照：meta 命令前后 `contracts/current.json` 未被 meta 改写  
- [ ] 在会话末写简短记录：成功点 / 卡点 / 是否值得修 skill 文案（**勿**默默改 freeze/gate 语义）  

可选写入：`docs/dogfood/meta-run-notes.md`（新建）或用户指定路径。

---

## 6. 失败时怎么排

| 现象 | 先查 |
|------|------|
| UNFROZEN | 未 `homer freeze` 或 current 丢失 |
| WAVE_NOT_OPEN | 已 close 又 record |
| USAGE on record-outcome | active claim 缺 `--gate-result` 或 failed 缺 error-code |
| BRIEF_HASH_MISMATCH | 手改了 brief 体 |
| claim 冲突 | 路径重叠 → 串行或 `record-event lease_conflict` |
| skill 未生效 | 重新 `init --with-skills`；读 `.agents/skills/homer-meta/SKILL.md` |

回归命令（非实战主路径）：

```bash
npm run test:meta-stress
npm run meta-stress:wave -- --tmp
```

---

## 7. 禁止事项

- 不要在 dogfood 里「为了绿」跳过 gate / 伪造 evidence  
- 不要让 implementer 互聊改接口（星型；改契约 = 新 freeze）  
- 不要 auto-promote  
- 不要把 Suite MS 失败当模型智力问题；先分控制面 vs skill 遵守  

---

## 8. Suggested skills

新会话**应按需 invoke**（不要一次全开）：

1. **`homer-orchestrate`** — 主 agent 控制面纪律（freeze → claim → gate）  
2. **`homer-meta`** — 元层 prepare / wave / outcome / close / promote  
3. **`homer-implementer`** — 仅当 spawn 实现 sub 时；只读 cold-start + allowed_paths  
4. **`verification-before-completion`** — 宣称「dogfood 成功」前必须有 report/brief 证据  
5. **`diagnosing-bugs`**（若实战挂在 CLI/盘状态）— 系统化排查，勿盲改规格  

可选：

- **`grilling`** — 若用户要对「实战结论 / 是否合并 main」做决策压力测试  
- **`check-work` / `review`** — 若 dogfood 产生代码 diff 要合进分支  

---

## 9. 给下一位 agent 的第一句话（可复制）

```text
请读仓库根目录 HANDOFF-dogfood-meta.md。目标：在本仓 feat/v1-cli 上做 Homer+Homer-meta 真宿主 dogfood（至少 1 波， ideally 2 波）。
先 npm run build 并 init --with-skills，加载 homer-orchestrate + homer-meta。
选题用文档型小改或 hash 测试级小任务。严格按 handoff §4 顺序执行，结束时勾选 §5 并写短 run notes。
不要重写 Suite MS，不要 auto-promote。
```

---

## 10. 参考链接（仓库内）

| 用途 | 路径 |
|------|------|
| Meta 总规格 | `docs/specs/meta/README.md` |
| 压测规格 Suite MS | `docs/specs/meta/stress/README.md` |
| Dogfood 短步骤 | `docs/dogfood/meta.md` |
| 能力矩阵 / 诚实洞 | `SUPPORT.md` |
| 产品边界 | `docs/知识库/产品共识.md` |
| Remote | https://github.com/Retr0-rgb-lab/Homer · branch `feat/v1-cli` |
