# Homer 宣传物料 · 产品事实（2026-08-05）

> 来源：README.zh-CN.md、docs/知识库/*。禁止编造版本号与未测宿主能力。

| 项 | 事实 |
|----|------|
| 名称 | Homer |
| 一句话 | 把 coding agents 在长程任务里用契约与门禁连接起来的控制面 |
| 不是 | 又一个 chat 编排框架；不是完整 agent runtime/IDE；不是纯提示词合集 |
| 精神内核 | Jointer——契约与门禁把编排「连接」起来；灵感自古希腊吟游诗人 Homer |
| 包 | `@pelec/homer`（MIT）；CLI：`homer` · `homer-meta` |
| 仓库 | https://github.com/Retr0-rgb-lab/Homer |
| 核心循环 | freeze（人批 L0）→ claim（路径租约）→ 实现 → gate（证据门禁） |
| 通信 | 星型 + 只读黑板 `.homer/`；禁实现型 sub 互聊改接口 |
| 并行 | 文件 lease 不重叠才 fan-out |
| Homer-meta | 可选外环；只读 `.homer/`；prepare / wave / promote（永不 auto-promote） |
| 宿主 v1 | Grok Build **full**；Kimi **skills-only**；其它 roadmap |

## 对比对象（业界常见，非贬低）

| 类型 | 代表 | Homer 差异化 |
|------|------|--------------|
| 图/状态机编排 | LangGraph 等 | 偏应用开发，非 git coding 控制面 |
| 角色扮演流水线 | MetaGPT、ChatDev | demo 向；棕地+契约门禁弱 |
| Spec 驱动 | OpenSpec、Spec Kit | 强对齐文档；弱 lease/并行门禁 |
| 长程 skill 方法论 | GSD | 流程强；硬门禁常靠自觉 |
| 通用 multi-agent 聊天 | 各类 mesh 编排 | 交接 prose、规格漂移、写冲突 |

Homer 楔子：L0 人批 + L1 冻结 + 制品交接 + 文件 lease + 可机检 gate + 诚实宿主矩阵 + meta 派发进化。
