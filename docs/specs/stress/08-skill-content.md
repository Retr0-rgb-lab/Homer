# Skill Content & Install Integrity — Spec v1.0

---

## 摘要

在 **不调用 LLM** 的前提下，压测 skill 模板完整性与 `homer init` 安装保真度。

## 1. 模板路径（源）

```text
templates/skills/homer-orchestrate/SKILL.md
templates/skills/homer-implementer/SKILL.md
```

## 2. 结构要求（机器可检）

### 2.1 orchestrate

必须出现（大小写不敏感或原文匹配，测试锁定一种）：

| 类别 | 必选子串/模式 |
|------|----------------|
| 冻结 | `homer freeze` 或 `freeze` |
| 租约 | `homer claim` 或 `claim` |
| 门禁 | `homer gate` 或 `gate` |
| 人批 L0 | `L0` 与（`human` 或 `批准` 或 `approv`） |
| 禁 peer | `peer` 与（`not` / `禁止` / `never` / `do not`） |
| full vs sequential | `full` 与（`parallel` 或 `skills-only` 或 `sequential`） |

### 2.2 implementer

| 类别 | 必选 |
|------|------|
| cold-start | `cold-start` 或 `cold start` |
| return | `return.json` |
| open_questions | `open_questions` |
| 不改契约 | `contract` 与（`not` / `禁止` / `never` / `do not`） |
| lease 边界 | `allowed` 或 `lease` 或 `paths` |

### 2.3 格式

- 文件非空，UTF-8  
- 建议含 Markdown 标题 `#` 或 `##` 至少一个  
- 可选 YAML frontmatter `name:` — 若存在则 name 含 `homer`

## 3. Init 保真

### 3.1 新装

`init --hosts grok,kimi` 后：

| Host | 路径 |
|------|------|
| grok/agents | `.agents/skills/homer-orchestrate/SKILL.md` 与 `homer-implementer` |
| kimi | `.kimi/skills/homer-orchestrate/SKILL.md` 与 `homer-implementer` |

内容 **等于** 对应 template（字节或规范化换行后哈希一致）。

### 3.2 无 force 再 init

- 已存在 skill **不**被覆盖（与 05/06 一致）  
- 已 freeze 的 contracts **保留**  

### 3.3 force

- `--force` 时 skill 恢复为 template（若实现支持）；测试锁定当前 `init` 行为与 06 一致  

## 4. 测试位置

```text
tests/skill/content.test.ts
tests/init.test.ts          # 可扩展，避免重复失败
```

## 5. 验收

- [ ] 2.1、2.2 子串检查全过  
- [ ] 3.1 哈希/内容一致  
- [ ] 3.2 再 init 保护契约  

## 6. 不在范围

- 多语言 skill 翻译  
- Marketplace 签名  

## 7. 版本

| Ver | Note |
|-----|------|
| v1.0 | 初稿 |
