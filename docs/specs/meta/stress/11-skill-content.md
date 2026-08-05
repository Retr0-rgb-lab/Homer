# Suite MS — Skill Content — Spec v1.0

---

## 摘要

无 LLM：检查 `homer-meta` skill 与 `homer-orchestrate` Optional 交叉引用完整性；`init --with-skills` 保真。

## 1. 场景

| ID | 检查 | 期望 |
|----|------|------|
| MS-SKILL-1 | `templates/skills/homer-meta/SKILL.md` 含 prepare/wave/record-outcome/close/promote 禁用自动 promote | 子串存在 |
| MS-SKILL-2 | orchestrate 模板含 `Optional: Homer-meta` | 存在 |
| MS-SKILL-3 | `initMeta({withSkills:true})` 安装路径与 hash/内容一致 | 与 Meta-C init-skills 对齐并可扩 |
| MS-SKILL-4 | implementer skill **不**要求写 `.homer-meta` | 模板禁写句存在或 orchestrate 声明 |

## 2. 非目标

- 证明模型会遵守 skill  
- 真宿主安装矩阵 full e2e  

## 3. 验收

- [ ] MS-SKILL-1..3 must  
