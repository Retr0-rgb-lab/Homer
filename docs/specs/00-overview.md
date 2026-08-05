# Homer v1 Control Plane — Spec v1.1

> 日期: 2026-08-05  
> 依据: `docs/知识库/产品共识.md`、`架构与协议.md`、`能力矩阵与测试.md`、`问题与业界对照.md`  
> 基线分支: `main`  
> 前置依赖: 产品 grilling 共识已写入知识库；仓库为空 greenfield  
> License: MIT  
> Oracle: v1.0 → v1.1（2026-08-05）  

---

## 摘要

Homer 是一个 **TypeScript CLI 控制面**：用冻结契约（L0/L1）、文件 lease、制品交接与 `gate` 门禁，把长程任务中的 coding agents「连接」起来，而不是让它们群聊协作。v1 交付垂直完整切片——协议 + 全套 CLI + Grok Build full 适配 + Kimi skills-only 适配 + 测试门槛 C——并在 GitHub 以 MIT 开源。

## 0. 前置依赖

- 产品决策已锁定（见知识库）；本 spec 将其 **字段化、可测试化**。  
- 远程仓库：`https://github.com/Retr0-rgb-lab/Homer`（初始为空）。  
- 本地仅有 `docs/知识库`、`docs/specs`（本目录）、`docs/plans` 骨架。  
- **无** 现有 `package.json` / 源码。

## 1. 现状

| 区域 | 状态 |
|------|------|
| 产品共识 | 已有，权威在 `docs/知识库/产品共识.md` |
| 实现代码 | 无 |
| CLI | 未实现 |
| `.homer/` | 规范未落地为 schema/代码 |
| 宿主 skills | 未编写 |
| CI / 测试 | 无 |
| License | MIT（本变更加入） |

### 1.1 要解决的问题

长程 multi-agent 编码中的：token 浪费、交接丢失、上下文矛盾、文件冲突、无硬门禁。业界有 subagent/worktree/SDD，但缺少 **可机检的 lease + freeze + evidence gate** 控制面。

### 1.2 方法

三层：

1. 仓库黑板 `.homer/`  
2. CLI：`init|freeze|status|claim|release|validate|gate|version`  
3. 宿主 skills（Grok full / Kimi skills-only）

## 2. 需要做的工作（实现阶段总表）

详细 I/O 见模块 01–07。实现时按 §5 波浪执行。

### 2.1 仓库与工程基座

- MIT `LICENSE`、根 `README.md`、`package.json`（`@retr0-rgb-lab/homer`）、TS 工程、`bin/homer`  
- `src/` 核心库：paths、schema load、lease 算法、gate 引擎、fs 原子写  
- 运行时 schema：npm 包内 `schemas/`（或 `dist/schemas/`）与 `docs/specs/schemas` 保持同步；单测 assert 关键键 required 字段一致 

### 2.2 契约与黑板

- 实现 01/02/schemas：目录创建、L0 槽位检测、L1 校验、freeze 写版本  

### 2.3 Claim / Packet / Evidence

- 实现 03/04：claim 冲突检测、release、validate 回传包、gate 组合规则  

### 2.4 CLI 表面

- 实现 05：commander/cac 等；统一 JSON/文本输出与退出码  

### 2.5 Init 与宿主

- 实现 06：拷贝 skill 模板到 Grok/Kimi/可选 `.agents`  

### 2.6 测试门槛 C

- 实现 07：unit + fixture 反回归 + init 路径集成  

## 3. 文件变更清单（实现预期）

| 文件/目录 | 变更 | 节/模块 |
|-----------|------|---------|
| `LICENSE` | 已有 MIT | 本 spec 前置 |
| `package.json` | 新建 | 2.1 |
| `src/**` | 新建核心 | 2.1–2.4 |
| `templates/skills/**` | 新建 | 2.5 / 06 |
| `tests/**` | 新建 | 2.6 / 07 |
| `README.md` | 新建 | 发布 |
| `SUPPORT.md` 或矩阵表 | 新建 | 06 |
| `docs/specs/**` | 本目录规格 | 当前 |

## 4. 架构图

```
                    ┌──────────────┐
                    │ Human (L0)   │
                    └──────┬───────┘
                           │ approve
                           ▼
┌──────────────────────────────────────────────┐
│ Host: Grok Build (full) / Kimi (skills-only) │
│ Skills: freeze → claim → work → evidence     │
└──────────────────────┬───────────────────────┘
                       │ read/write
                       ▼
              ┌─────────────────┐
              │  .homer/ board  │
              │ contracts/claims│
              │ packets/evidence│
              └────────┬────────┘
                       │ enforce
                       ▼
              ┌─────────────────┐
              │  homer CLI      │
              │ freeze claim    │
              │ validate gate   │
              └─────────────────┘

Topology: star (parent↔child). No implementer peer chat.
Parallel only if path leases disjoint.
```

## 5. 实施顺序（波浪）

| Wave | 内容 | 依赖 | 估计 |
|------|------|------|------|
| W0 | 工程基座 + LICENSE/README/package | 无 | 0.5d |
| W1 | schemas + blackboard + contract freeze | W0 | 1–1.5d |
| W2 | claim/lease + packet/evidence + gate | W1 | 1.5–2d |
| W3 | CLI 接线全部命令 | W2 | 0.5–1d |
| W4 | init + Grok/Kimi skills 模板 | W3 | 1d |
| W5 | 测试门槛 C + SUPPORT 矩阵 + dogfood 文档 | W4 | 1–1.5d |

同 wave 内按文件不冲突可并行；W1 的 schema 与 path util 可并行于不同包路径。

**本 SPE 阶段（用户当前请求）：仅规格入库 + MIT + 连 GitHub；不执行 W0–W5 实现。**

## 6. 验收标准（v1 产品）

- [ ] `@retr0-rgb-lab/homer` 可安装，`homer version` 可用  
- [ ] `homer init` 创建 `.homer/` 并安装 Grok + Kimi skills  
- [ ] `homer freeze` 拒绝缺 L0 槽位/非法 L1  
- [ ] `homer claim` 拒绝路径重叠与 single_owner 冲突  
- [ ] `homer gate` 拒绝越权路径、forbidden、缺 evidence  
- [ ] 测试门槛 C 全绿（见 07）  
- [ ] SUPPORT 矩阵：Grok=full，Kimi=skills-only，与实现一致  
- [ ] MIT 许可证文件存在且 README 声明  
- [ ] 至少一个 dogfood 文档案例  

## 7. 不在范围（v1）

- CLI `spawn` / `run-wave` / daemon / GUI / 云  
- 实现 sub 之间 peer 通信  
- 除 Grok 外的 L3 full  
- 对标 GSD 全套方法论命令  
- Rust 重写  
- 强制每 claim 一个 git worktree（**建议**由 Grok skill 使用 worktree，CLI 不强制；见 06）  

## 8. 版本变更

| Ver | Date | Note |
|-----|------|------|
| v1.0 | 2026-08-05 | 初稿 |
| v1.1 | 2026-08-05 | Oracle REVISE→修复：freeze supersede claims、version 强制改写、glob 黄金向量 a–l、gate 状态机、budget 强制、CLI 错误码 |
